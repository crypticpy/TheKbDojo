# backend/app/connectors/jira/connector.py
"""Jira connector: issues, fetch + search (read-only for the pilot).

Fetch flow: validate the issue key against the path-metacharacter
boundary, GET ``/rest/api/2/issue/{key}`` (REST API v2 — v3 returns
Atlassian Document Format JSON for ``description``, which we do not
want to parse), pull comments from the ``/comment`` sub-resource, and
map into a :class:`~app.connectors.base.ContextDocument` (mapping lives
in :mod:`.mapping`).

Auth is HTTP Basic with ``email:api_token`` (Jira Cloud API token
auth) — no OAuth, no strategy plumbing. Every GET passes the SSRF guard
and gets bounded 429/5xx exponential-backoff retries; a 401 is terminal
without retry, since Basic auth has no token to refresh.

``search()`` builds a JQL ``text ~`` query; the free-text query is
sanitized for JQL string-literal safety before it is ever interpolated
(see :mod:`.mapping`'s sibling, the sanitizer below).
"""

import asyncio
import logging
import re
from typing import Any

import httpx

from ..base import (
    ConnectorNotFoundError,
    ConnectorUpstreamError,
    ContextConnector,
    ContextDocument,
    SearchPage,
)
from ..config import JiraConfig, get_connectors_settings, get_jira_config
from ..registry import register_connector
from ..security import ensure_url_allowed
from .mapping import map_issue, map_issue_search_hit

logger = logging.getLogger(__name__)

# Jira issue keys (PROJ-123) or numeric issue ids. This is the
# SECURITY-CRITICAL boundary check: unlike ServiceNow (query param), the
# Jira identifier goes straight into the URL PATH, so anything else
# (e.g. "../secrets", "PROJ-1/../x") must never reach the request builder.
_EXTERNAL_ID_RE = re.compile(r"^(?:[A-Za-z][A-Za-z0-9_]{0,9}-[0-9]{1,9}|[0-9]{1,18})$")

# Offset pagination cursor: a plain offset, digits only (same posture as
# ServiceNow's Knowledge API cursor).
_OFFSET_RE = re.compile(r"^[0-9]{1,9}$")
_WHITESPACE_RE = re.compile(r"\s+")

# JQL string-literal escapes: `"` closes the quoted literal and `\` is
# the escape character, so both are the only characters that can break
# out of `text ~ "..."` into arbitrary JQL. Strip them before the query
# ever reaches the request.
MAX_QUERY_CHARS = 200
MIN_SEARCH_LIMIT = 1
MAX_SEARCH_LIMIT = 50

ISSUE_FIELDS = "summary,description,status,priority,assignee,reporter,created,updated,resolution"
SEARCH_FIELDS = "summary,status,priority,updated"

MAX_ATTEMPTS = 3
BACKOFF_BASE_S = 0.5
RETRYABLE_STATUSES = frozenset({429, 500, 502, 503, 504})


def sanitize_jql_text(query: str) -> str:
    """Strip JQL string-literal escapes and bound the length."""
    cleaned = query.replace('"', " ").replace("\\", " ")
    cleaned = _WHITESPACE_RE.sub(" ", cleaned).strip()
    return cleaned[:MAX_QUERY_CHARS]


def clamp_limit(limit: int) -> int:
    return max(MIN_SEARCH_LIMIT, min(limit, MAX_SEARCH_LIMIT))


@register_connector
class JiraConnector(ContextConnector):
    """Fetches and searches Jira issues."""

    name = "jira"
    title = "Jira"
    kinds = ("issue",)
    capabilities = frozenset({"fetch", "search"})

    def __init__(
        self,
        config: JiraConfig | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._config = config if config is not None else get_jira_config()
        self._transport = transport  # test seam: httpx.MockTransport

    def is_configured(self) -> bool:
        return self._config is not None

    def _require_config(self) -> JiraConfig:
        if self._config is None:
            raise ConnectorUpstreamError("Jira is not configured.", status_code=None)
        return self._config

    def _auth(self, config: JiraConfig) -> httpx.BasicAuth:
        return httpx.BasicAuth(config.email, config.api_token)

    async def _get(self, path: str, params: dict[str, str]) -> dict[str, Any]:
        """GET with SSRF guard + 429/5xx backoff; a 401 fails immediately (no retry)."""
        config = self._require_config()
        url = f"{config.instance_url}{path}"
        ensure_url_allowed(url, get_connectors_settings().allowed_hosts)

        last_error = "no response"
        last_status: int | None = None
        async with httpx.AsyncClient(
            timeout=config.timeout_s, transport=self._transport, auth=self._auth(config)
        ) as client:
            for attempt in range(MAX_ATTEMPTS):
                try:
                    response = await client.get(url, params=params)
                except httpx.HTTPError as e:
                    last_error, last_status = str(e), None
                    if attempt < MAX_ATTEMPTS - 1:
                        await asyncio.sleep(BACKOFF_BASE_S * 2**attempt)
                    continue
                if response.status_code == 401:
                    raise ConnectorUpstreamError("Jira authentication failed.", status_code=401)
                if response.status_code == 404:
                    raise ConnectorNotFoundError("Record not found in Jira.")
                if response.status_code < 400:
                    payload: dict[str, Any] = response.json()
                    return payload
                last_error = f"Jira answered HTTP {response.status_code}"
                last_status = response.status_code
                if response.status_code not in RETRYABLE_STATUSES:
                    break
                if attempt < MAX_ATTEMPTS - 1:
                    await asyncio.sleep(BACKOFF_BASE_S * 2**attempt)
        raise ConnectorUpstreamError(last_error, status_code=last_status)

    async def fetch(self, external_id: str, kind: str = "issue") -> ContextDocument:
        if kind not in self.kinds:
            raise ConnectorNotFoundError(f"Jira connector cannot fetch kind '{kind}'.")
        if not _EXTERNAL_ID_RE.fullmatch(external_id):
            raise ConnectorNotFoundError(
                "Jira issue identifiers look like 'PROJ-123' or a numeric issue id."
            )
        config = self._require_config()
        record = await self._get(
            f"/rest/api/2/issue/{external_id}",
            {"fields": ISSUE_FIELDS},
        )
        comments_payload = await self._get(
            f"/rest/api/2/issue/{external_id}/comment",
            {"maxResults": str(config.max_comments)},
        )
        comments: list[dict[str, Any]] = comments_payload.get("comments") or []
        return map_issue(record, comments, config.instance_url)

    async def search(
        self, query: str, kind: str, limit: int = 10, cursor: str | None = None
    ) -> SearchPage:
        if kind != "issue":
            raise ConnectorNotFoundError(f"Jira connector cannot search kind '{kind}'.")
        self._require_config()
        sanitized = sanitize_jql_text(query)
        if not sanitized:
            return SearchPage(items=[], total=None, next_cursor=None)

        if cursor is None:
            start_at = 0
        else:
            if not _OFFSET_RE.fullmatch(cursor):
                raise ConnectorNotFoundError("Invalid Jira search cursor.")
            start_at = int(cursor)

        bounded_limit = clamp_limit(limit)
        config = self._require_config()
        jql = f'text ~ "{sanitized}" ORDER BY updated DESC'
        payload = await self._get(
            "/rest/api/2/search",
            {
                "jql": jql,
                "startAt": str(start_at),
                "maxResults": str(bounded_limit),
                "fields": SEARCH_FIELDS,
            },
        )
        issues: list[dict[str, Any]] = payload.get("issues") or []
        total_raw = payload.get("total")
        total = total_raw if isinstance(total_raw, int) else None
        items = [map_issue_search_hit(row, config.instance_url) for row in issues]
        next_cursor = None
        full_page = len(issues) == bounded_limit
        if full_page and (total is None or start_at + bounded_limit < total):
            next_cursor = str(start_at + bounded_limit)
        return SearchPage(items=items, total=total, next_cursor=next_cursor)

    async def health_check(self) -> dict[str, Any]:
        if not self.is_configured():
            return {"status": "unconfigured"}
        try:
            await self._get("/rest/api/2/myself", {})
        except Exception as e:  # health must answer, never raise
            return {"status": "error", "detail": str(e)}
        return {"status": "ok"}
