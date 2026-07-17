# backend/app/connectors/servicenow/write.py
"""ServiceNow write-back: idempotent ``kb_knowledge`` article creation.

:class:`ServiceNowWriteMixin` is split out of ``connector.py`` to keep it
under the file-size convention; it assumes the class it's mixed into
supplies ``_require_config()``, ``_get()``, and ``_post()`` (see
:class:`~app.connectors.servicenow.connector.ServiceNowConnector`), and
so shares that class's auth, SSRF, and retry plumbing — including the
non-retrying POST path, since a create is not idempotent at the HTTP
layer (a 500 may still have written the record).

Idempotency: every article this connector writes carries a
``kbdojo:{correlation_id}`` marker in its ``meta`` field. Before
creating, :meth:`write_back` looks the marker up by exact match — a
second publish with the same correlation id finds the existing row and
returns ``created=False`` instead of writing a duplicate article. The
lookup-then-create pair is not atomic: two truly concurrent publishes
with the same id can both miss the lookup and create duplicates
(ServiceNow offers no unique constraint here) — accepted for the pilot,
where the UI already serializes retries per article.

Correlation id validation is security-relevant: the id is interpolated
into ``sysparm_query``, so it is checked against a strict token pattern
before it ever reaches ServiceNow — same posture as the search cursor
validation in :mod:`.search`.
"""

import re
from typing import Any, Protocol

from ..base import ConnectorConfigurationError, ConnectorError, KBDraft, WriteResult
from ..config import ServiceNowConfig
from .mapping import raw

#: Correlation ids are opaque idempotency tokens the caller mints; bound
#: the charset before it reaches sysparm_query (same posture as SYS_ID_RE).
CORRELATION_ID_RE = re.compile(r"^[A-Za-z0-9-]{8,64}$")


def _kb_deep_link(instance_url: str, external_id: str) -> str:
    """Deep link to a KB article (mirrors ``mapping.map_kb_article``)."""
    return f"{instance_url}/kb_view.do?sysparm_article={external_id}"


class _WriterHost(Protocol):
    """What :class:`ServiceNowWriteMixin` needs from the class it's mixed into."""

    def _require_config(self) -> ServiceNowConfig:
        pass

    async def _get(self, path: str, params: dict[str, str]) -> dict[str, Any]:
        pass

    async def _post(self, path: str, json_body: dict[str, Any]) -> dict[str, Any]:
        pass


class ServiceNowWriteMixin:
    """``write_back()``, mixed into the connector."""

    async def write_back(self: _WriterHost, draft: KBDraft) -> WriteResult:
        config = self._require_config()
        if not config.allow_write:
            raise ConnectorConfigurationError(
                "ServiceNow write-back is disabled (set SERVICENOW_ALLOW_WRITE=true)."
            )
        if not CORRELATION_ID_RE.fullmatch(draft.correlation_id):
            raise ConnectorError(
                "Invalid correlation id: must be 8-64 characters of letters, digits, or '-'."
            )
        token = f"kbdojo:{draft.correlation_id}"

        existing = await self._get(
            "/api/now/table/kb_knowledge",
            {
                "sysparm_query": f"meta={token}",
                "sysparm_fields": "sys_id,number",
                "sysparm_limit": "1",
            },
        )
        rows: list[dict[str, Any]] = existing.get("result") or []
        if rows:
            row = rows[0]
            external_id = raw(row, "number") or raw(row, "sys_id")
            return WriteResult(
                connector="servicenow",
                created=False,
                external_id=external_id,
                url=_kb_deep_link(config.instance_url, external_id),
            )

        body: dict[str, Any] = {
            "short_description": draft.title,
            "text": draft.body_html,
            "meta": token,
            "workflow_state": "draft",
        }
        if config.kb_base:
            body["kb_knowledge_base"] = config.kb_base

        created = await self._post("/api/now/table/kb_knowledge", body)
        record: dict[str, Any] = created.get("result") or {}
        external_id = raw(record, "number") or raw(record, "sys_id")
        return WriteResult(
            connector="servicenow",
            created=True,
            external_id=external_id,
            url=_kb_deep_link(config.instance_url, external_id),
        )
