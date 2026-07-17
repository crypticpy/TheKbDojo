# backend/app/connectors/jira/mapping.py
"""Map Jira REST API v2 issue/search records into ContextDocuments.

REST API **v2** is deliberate: v3 returns Atlassian Document Format JSON
for ``description``/comment bodies, which we do not want to parse. Every
nested lookup here tolerates ``None`` or a missing key at any level —
Jira happily omits ``assignee``, ``resolution``, etc. on an issue.
"""

from typing import Any

from ..base import ContextDocument, ContextNote, SearchHit

#: Issue fields carried in ContextDocument.fields, in presentation order.
_ISSUE_FIELD_NAMES: tuple[str, ...] = (
    "status",
    "priority",
    "assignee",
    "reporter",
    "created",
    "updated",
    "resolution",
    "description",
)

#: Fields whose value is a nested object exposing a display string
#: (``.name`` for status/priority/resolution, ``.displayName`` for people).
_NESTED_NAME_FIELDS: frozenset[str] = frozenset({"status", "priority", "resolution"})
_NESTED_DISPLAY_NAME_FIELDS: frozenset[str] = frozenset({"assignee", "reporter"})


def _str_or_empty(value: Any) -> str:
    return str(value) if value not in (None, "") else ""


def field_value(fields: dict[str, Any], name: str) -> str:
    """Display value of one issue field, tolerating missing/None at every level."""
    raw = fields.get(name) if isinstance(fields, dict) else None
    if name in _NESTED_NAME_FIELDS:
        raw = raw.get("name") if isinstance(raw, dict) else None
    elif name in _NESTED_DISPLAY_NAME_FIELDS:
        raw = raw.get("displayName") if isinstance(raw, dict) else None
    return _str_or_empty(raw)


def map_comment(row: dict[str, Any]) -> ContextNote:
    """One ``/comment`` row → ContextNote."""
    author = row.get("author") if isinstance(row, dict) else None
    display_name = author.get("displayName") if isinstance(author, dict) else None
    return ContextNote(
        author=_str_or_empty(display_name),
        timestamp=_str_or_empty(row.get("created") if isinstance(row, dict) else None),
        kind="comment",
        text=_str_or_empty(row.get("body") if isinstance(row, dict) else None),
    )


def map_issue(
    record: dict[str, Any],
    comments: list[dict[str, Any]],
    instance_url: str,
) -> ContextDocument:
    """Issue record + its comments → ContextDocument."""
    key = _str_or_empty(record.get("key"))
    fields: dict[str, Any] = record.get("fields") or {}
    return ContextDocument(
        connector="jira",
        kind="issue",
        external_id=key,
        title=field_value(fields, "summary"),
        url=f"{instance_url}/browse/{key}" if key else None,
        fields={
            name: field_value(fields, name)
            for name in _ISSUE_FIELD_NAMES
            if field_value(fields, name)
        },
        notes=[map_comment(row) for row in comments],
    )


def map_issue_search_hit(record: dict[str, Any], instance_url: str) -> SearchHit:
    """One ``/search`` issue row → SearchHit."""
    key = _str_or_empty(record.get("key"))
    fields: dict[str, Any] = record.get("fields") or {}
    snippet = " · ".join(
        p
        for p in (
            field_value(fields, "status"),
            field_value(fields, "priority"),
            _str_or_empty(fields.get("updated")),
        )
        if p
    )
    return SearchHit(
        connector="jira",
        kind="issue",
        external_id=key,
        title=_str_or_empty(fields.get("summary")),
        snippet=snippet,
        url=f"{instance_url}/browse/{key}" if key else None,
    )
