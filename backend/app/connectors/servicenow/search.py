# backend/app/connectors/servicenow/search.py
"""ServiceNow search: incident Table API keyset pagination + Knowledge API offset pagination.

:class:`ServiceNowSearchMixin` is split out of ``connector.py`` to keep it
under the file-size convention; it assumes the class it's mixed into
supplies ``_require_config()``, ``_get_raw()``, and ``_get()`` (see
:class:`~app.connectors.servicenow.connector.ServiceNowConnector`), and
so shares that class's auth, backoff, and SSRF plumbing.

Query sanitization (:func:`sanitize_query`) is the security-relevant
piece: ``^`` chains ServiceNow encoded-query conditions (e.g.
``^ORDERBYDESC`` can inject sort/administrative clauses), so user query
text is stripped of it before it ever reaches ``sysparm_query``.
"""

import re
from typing import Any, Protocol

import httpx

from ..base import ConnectorNotFoundError, SearchPage
from ..config import ServiceNowConfig
from .mapping import (
    INCIDENT_SEARCH_FIELDS,
    SYS_ID_RE,
    map_incident_search_hit,
    map_kb_search_hit,
    raw,
)

# Knowledge API pagination cursor: a plain offset, digits only.
_OFFSET_RE = re.compile(r"^[0-9]{1,9}$")
_WHITESPACE_RE = re.compile(r"\s+")

MAX_QUERY_CHARS = 200
MIN_SEARCH_LIMIT = 1
MAX_SEARCH_LIMIT = 50


def sanitize_query(query: str) -> str:
    """Strip encoded-query operator characters and bound the length."""
    cleaned = query.replace("^", " ")
    cleaned = _WHITESPACE_RE.sub(" ", cleaned).strip()
    return cleaned[:MAX_QUERY_CHARS]


def clamp_limit(limit: int) -> int:
    return max(MIN_SEARCH_LIMIT, min(limit, MAX_SEARCH_LIMIT))


def _parse_total_count(headers: httpx.Headers) -> int | None:
    value = headers.get("X-Total-Count")
    if value is None:
        return None
    try:
        return int(value)
    except ValueError:
        return None


class _GetterHost(Protocol):
    """What :class:`ServiceNowSearchMixin` needs from the class it's mixed into."""

    def _require_config(self) -> ServiceNowConfig:
        pass

    async def _get_raw(
        self, path: str, params: dict[str, str]
    ) -> tuple[dict[str, Any], httpx.Headers]:
        pass

    async def _get(self, path: str, params: dict[str, str]) -> dict[str, Any]:
        pass

    async def _search_incidents(self, query: str, limit: int, cursor: str | None) -> SearchPage:
        pass

    async def _search_kb_articles(self, query: str, limit: int, cursor: str | None) -> SearchPage:
        pass


class ServiceNowSearchMixin:
    """``search()`` plus its per-kind implementations, mixed into the connector."""

    async def search(
        self: _GetterHost, query: str, kind: str, limit: int = 10, cursor: str | None = None
    ) -> SearchPage:
        self._require_config()
        sanitized = sanitize_query(query)
        if not sanitized:
            return SearchPage(items=[], total=None, next_cursor=None)
        bounded_limit = clamp_limit(limit)
        if kind == "incident":
            return await self._search_incidents(sanitized, bounded_limit, cursor)
        if kind == "kb_article":
            return await self._search_kb_articles(sanitized, bounded_limit, cursor)
        raise ConnectorNotFoundError(f"ServiceNow connector cannot search kind '{kind}'.")

    async def _search_incidents(
        self: _GetterHost, query: str, limit: int, cursor: str | None
    ) -> SearchPage:
        """Table API keyset pagination over incidents (cursor = last sys_id)."""
        config = self._require_config()
        encoded_query = f"short_descriptionLIKE{query}^ORnumberSTARTSWITH{query}^ORDERBYsys_id"
        if cursor is not None:
            if not SYS_ID_RE.fullmatch(cursor.lower()):
                raise ConnectorNotFoundError("Invalid ServiceNow search cursor.")
            encoded_query = f"sys_id>{cursor}^{encoded_query}"
        payload, headers = await self._get_raw(
            "/api/now/table/incident",
            {
                "sysparm_query": encoded_query,
                "sysparm_display_value": "all",
                "sysparm_limit": str(limit),
                "sysparm_fields": ",".join(INCIDENT_SEARCH_FIELDS),
            },
        )
        rows: list[dict[str, Any]] = payload.get("result") or []
        items = [map_incident_search_hit(row, config.instance_url) for row in rows]
        next_cursor = raw(rows[-1], "sys_id") if rows and len(rows) == limit else None
        return SearchPage(items=items, total=_parse_total_count(headers), next_cursor=next_cursor)

    async def _search_kb_articles(
        self: _GetterHost, query: str, limit: int, cursor: str | None
    ) -> SearchPage:
        """Knowledge API offset pagination over KB articles (cursor = offset)."""
        config = self._require_config()
        if cursor is None:
            offset = 0
        else:
            if not _OFFSET_RE.fullmatch(cursor):
                raise ConnectorNotFoundError("Invalid ServiceNow search cursor.")
            offset = int(cursor)
        payload = await self._get(
            "/api/sn_km_api/knowledge/articles",
            {"query": query, "limit": str(limit), "offset": str(offset)},
        )
        result: dict[str, Any] = payload.get("result") or {}
        meta: dict[str, Any] = result.get("meta") or {}
        articles: list[dict[str, Any]] = result.get("articles") or []
        total_raw = meta.get("count")
        total = (
            int(total_raw)
            if isinstance(total_raw, int | str) and str(total_raw).isdigit()
            else None
        )
        items = [map_kb_search_hit(article, config.instance_url) for article in articles]
        next_cursor = None
        if len(articles) == limit and (total is None or offset + limit < total):
            next_cursor = str(offset + limit)
        return SearchPage(items=items, total=total, next_cursor=next_cursor)
