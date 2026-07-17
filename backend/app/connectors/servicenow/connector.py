# backend/app/connectors/servicenow/connector.py
"""ServiceNow connector: incidents + KB articles, fetch + search + write-back.

Fetch flow: resolve the record (number or sys_id) with
``sysparm_display_value=all`` and a ``sysparm_fields`` allowlist, pull
incident comments/work notes from ``sys_journal_field``, and map into a
:class:`~app.connectors.base.ContextDocument`. ``search()`` (Table API
keyset pagination for incidents, Knowledge API offset pagination for KB
articles) lives in :mod:`.search`; ``write_back()`` (idempotent
``kb_knowledge`` article creation) lives in :mod:`.write`. Both are mixed
in below to keep this file under the file-size convention.

Auth is pluggable (:mod:`.auth`): Basic for the pilot, OAuth 2.0 password
grant behind ``SERVICENOW_AUTH=oauth``. Every GET passes the SSRF guard
and gets bounded 429/5xx exponential-backoff retries; a single 401 gets
one invalidate-and-retry before failing terminally. POSTs (write-back)
share the SSRF guard and the single 401 retry, but never retry on
429/5xx — a create is not idempotent, so a retried write could double
the article.
"""

import asyncio
import logging
import re
from typing import Any
from urllib.parse import urlparse

import httpx

from ..base import (
    ConnectorNotFoundError,
    ConnectorUpstreamError,
    ContextConnector,
    ContextDocument,
)
from ..config import ServiceNowConfig, get_connectors_settings, get_servicenow_config
from ..registry import register_connector
from ..security import ensure_url_allowed
from .auth import AuthStrategy, build_auth_strategy
from .mapping import (
    INCIDENT_FIELDS,
    JOURNAL_FIELDS,
    KB_FIELDS,
    SYS_ID_RE,
    map_incident,
    map_kb_article,
    raw,
)
from .search import ServiceNowSearchMixin
from .write import ServiceNowWriteMixin

logger = logging.getLogger(__name__)

# Incident/KB numbers (INC0010001, KB0012345) and sys_ids are strictly
# alphanumeric. Anything else would reach the encoded query, where
# characters like ^ act as ServiceNow query operators — reject it at
# the boundary.
_EXTERNAL_ID_RE = re.compile(r"^[A-Za-z0-9]{1,64}$")

MAX_ATTEMPTS = 3
BACKOFF_BASE_S = 0.5
RETRYABLE_STATUSES = frozenset({429, 500, 502, 503, 504})


@register_connector
class ServiceNowConnector(ServiceNowSearchMixin, ServiceNowWriteMixin, ContextConnector):
    """Fetches, searches, and (when enabled) writes ServiceNow incidents + KB articles."""

    name = "servicenow"
    title = "ServiceNow"
    kinds = ("incident", "kb_article")
    capabilities = frozenset({"fetch", "search", "write_kb"})

    def effective_capabilities(self) -> list[str]:
        caps = set(self.capabilities)
        config = self._config
        if config is None or not config.allow_write:
            caps.discard("write_kb")
        return sorted(caps)

    def write_target(self) -> str | None:
        config = self._config
        if config is None or not config.allow_write:
            return None
        return urlparse(config.instance_url).hostname

    def __init__(
        self,
        config: ServiceNowConfig | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._config = config if config is not None else get_servicenow_config()
        self._transport = transport  # test seam: httpx.MockTransport
        self._auth: AuthStrategy | None = (
            build_auth_strategy(self._config, transport) if self._config is not None else None
        )

    def is_configured(self) -> bool:
        return self._config is not None

    def _require_config(self) -> ServiceNowConfig:
        if self._config is None:
            raise ConnectorUpstreamError("ServiceNow is not configured.", status_code=None)
        return self._config

    def _auth_strategy(self) -> AuthStrategy:
        self._require_config()
        if self._auth is None:  # pragma: no cover - config implies _auth was built in __init__
            raise ConnectorUpstreamError("ServiceNow is not configured.", status_code=None)
        return self._auth

    async def _auth_headers(self) -> dict[str, str]:
        return await self._auth_strategy().headers()

    async def _send_once(
        self,
        client: httpx.AsyncClient,
        method: str,
        url: str,
        params: dict[str, str] | None = None,
        json_body: dict[str, Any] | None = None,
    ) -> tuple[httpx.Response | None, str, int | None]:
        """One request, including the single 401 invalidate-and-retry dance.

        Returns ``(response, error_message, status_code)``; ``response``
        is None only on a transport-level failure.
        """
        retried_401 = False
        while True:
            headers = await self._auth_headers()
            try:
                response = await client.request(
                    method, url, params=params, json=json_body, headers=headers
                )
            except httpx.HTTPError as e:
                return None, str(e), None
            if response.status_code == 401 and not retried_401:
                retried_401 = True
                self._auth_strategy().invalidate()
                continue
            if response.status_code == 401:
                raise ConnectorUpstreamError("ServiceNow authentication failed.", status_code=401)
            if response.status_code == 404:
                raise ConnectorNotFoundError("Record not found in ServiceNow.")
            if response.status_code < 400:
                return response, "", None
            return (
                response,
                f"ServiceNow answered HTTP {response.status_code}",
                response.status_code,
            )

    async def _get_raw(
        self, path: str, params: dict[str, str]
    ) -> tuple[dict[str, Any], httpx.Headers]:
        """GET with SSRF guard + 429/5xx backoff. Returns (payload, headers).

        Search needs response headers for ``X-Total-Count``; ``_get``
        below is the plain-payload wrapper every other caller uses.
        """
        config = self._require_config()
        url = f"{config.instance_url}{path}"
        ensure_url_allowed(url, get_connectors_settings().allowed_hosts)

        last_error = "no response"
        last_status: int | None = None
        async with httpx.AsyncClient(timeout=config.timeout_s, transport=self._transport) as client:
            for attempt in range(MAX_ATTEMPTS):
                response, error, status = await self._send_once(client, "GET", url, params=params)
                if response is not None and response.status_code < 400:
                    payload: dict[str, Any] = response.json()
                    return payload, response.headers
                last_error, last_status = error, status
                if response is not None and response.status_code not in RETRYABLE_STATUSES:
                    break
                if attempt < MAX_ATTEMPTS - 1:
                    await asyncio.sleep(BACKOFF_BASE_S * 2**attempt)
        raise ConnectorUpstreamError(last_error, status_code=last_status)

    async def _get(self, path: str, params: dict[str, str]) -> dict[str, Any]:
        payload, _ = await self._get_raw(path, params)
        return payload

    async def _post(self, path: str, json_body: dict[str, Any]) -> dict[str, Any]:
        """POST with SSRF guard + single 401 retry, but NO 429/5xx retry.

        A create is not idempotent — a 500 may still have written the
        record — so unlike ``_get_raw`` this makes exactly one attempt
        (beyond the 401 invalidate-and-retry, which is safe: a 401
        response means nothing was created).
        """
        config = self._require_config()
        url = f"{config.instance_url}{path}"
        ensure_url_allowed(url, get_connectors_settings().allowed_hosts)

        async with httpx.AsyncClient(timeout=config.timeout_s, transport=self._transport) as client:
            response, error, status = await self._send_once(
                client, "POST", url, json_body=json_body
            )
        if response is not None and response.status_code < 400:
            payload: dict[str, Any] = response.json()
            return payload
        raise ConnectorUpstreamError(error, status_code=status)

    async def _fetch_incident_record(self, external_id: str) -> dict[str, Any]:
        if not _EXTERNAL_ID_RE.fullmatch(external_id):
            raise ConnectorNotFoundError(
                "Incident identifiers are alphanumeric (e.g. INC0012345 or a sys_id)."
            )
        key = "sys_id" if SYS_ID_RE.fullmatch(external_id.lower()) else "number"
        data = await self._get(
            "/api/now/table/incident",
            {
                "sysparm_query": f"{key}={external_id}",
                "sysparm_display_value": "all",
                "sysparm_fields": ",".join(INCIDENT_FIELDS),
                "sysparm_limit": "1",
            },
        )
        results: list[dict[str, Any]] = data.get("result") or []
        if not results:
            raise ConnectorNotFoundError(f"Incident '{external_id}' not found in ServiceNow.")
        return results[0]

    async def _fetch_kb_record(self, external_id: str) -> dict[str, Any]:
        if not _EXTERNAL_ID_RE.fullmatch(external_id):
            raise ConnectorNotFoundError(
                "KB article identifiers are alphanumeric (e.g. KB0012345 or a sys_id)."
            )
        key = "sys_id" if SYS_ID_RE.fullmatch(external_id.lower()) else "number"
        data = await self._get(
            "/api/now/table/kb_knowledge",
            {
                "sysparm_query": f"{key}={external_id}",
                "sysparm_display_value": "all",
                "sysparm_fields": ",".join(KB_FIELDS),
                "sysparm_limit": "1",
            },
        )
        results: list[dict[str, Any]] = data.get("result") or []
        if not results:
            raise ConnectorNotFoundError(f"KB article '{external_id}' not found in ServiceNow.")
        return results[0]

    async def _fetch_journal(self, sys_id: str) -> list[dict[str, Any]]:
        config = self._require_config()
        data = await self._get(
            "/api/now/table/sys_journal_field",
            {
                "sysparm_query": (
                    f"element_id={sys_id}" "^elementINcomments,work_notes" "^ORDERBYsys_created_on"
                ),
                "sysparm_display_value": "all",
                "sysparm_fields": ",".join(JOURNAL_FIELDS),
                "sysparm_limit": str(config.max_notes),
            },
        )
        return data.get("result") or []

    async def fetch(self, external_id: str, kind: str = "incident") -> ContextDocument:
        if kind not in self.kinds:
            raise ConnectorNotFoundError(f"ServiceNow connector cannot fetch kind '{kind}'.")
        config = self._require_config()
        if kind == "kb_article":
            record = await self._fetch_kb_record(external_id)
            return map_kb_article(record, config.instance_url)
        record = await self._fetch_incident_record(external_id)
        sys_id = raw(record, "sys_id")
        journal = await self._fetch_journal(sys_id) if sys_id else []
        return map_incident(record, journal, config.instance_url)

    async def health_check(self) -> dict[str, Any]:
        if not self.is_configured():
            return {"status": "unconfigured"}
        try:
            await self._get(
                "/api/now/table/incident",
                {"sysparm_limit": "1", "sysparm_fields": "number"},
            )
        except Exception as e:  # health must answer, never raise
            return {"status": "error", "detail": str(e)}
        return {"status": "ok"}
