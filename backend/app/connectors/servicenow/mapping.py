# backend/app/connectors/servicenow/mapping.py
"""Map ServiceNow Table API records into ContextDocuments.

Requests use ``sysparm_display_value=all``, so each field arrives as
``{"display_value": ..., "value": ...}``; :func:`display` tolerates the
plain-string shape too. ``INCIDENT_FIELDS`` doubles as the
``sysparm_fields`` allowlist — nothing outside it leaves ServiceNow.
"""

import re
from typing import Any

from ..base import ContextDocument, ContextNote, SearchHit

#: A ServiceNow sys_id: 32 lowercase hex chars. Shared by the connector
#: (number-vs-sys_id key selection) and search (cursor validation).
SYS_ID_RE = re.compile(r"^[0-9a-f]{32}$")

#: Incident fields we request and expose, in presentation order.
INCIDENT_FIELDS: tuple[str, ...] = (
    "sys_id",
    "number",
    "short_description",
    "description",
    "state",
    "priority",
    "impact",
    "urgency",
    "category",
    "caller_id",
    "assignment_group",
    "assigned_to",
    "opened_at",
    "sys_updated_on",
    "resolved_at",
    "close_notes",
    "cmdb_ci",
)

#: Journal fields we request for comments/work notes.
JOURNAL_FIELDS: tuple[str, ...] = ("sys_created_on", "sys_created_by", "element", "value")

#: KB article fields we request and expose, in presentation order.
KB_FIELDS: tuple[str, ...] = (
    "sys_id",
    "number",
    "short_description",
    "text",
    "workflow_state",
    "sys_updated_on",
    "kb_knowledge_base",
    "kb_category",
)

#: Fields carried in ContextDocument.fields (identity/title live elsewhere).
_CONTEXT_FIELDS = tuple(f for f in INCIDENT_FIELDS if f not in ("sys_id", "short_description"))

#: Fields carried in a KB ContextDocument.fields (identity/title live elsewhere).
_KB_CONTEXT_FIELDS = tuple(f for f in KB_FIELDS if f not in ("sys_id", "short_description"))

#: Fields requested for the incident Table API search (identity + list display).
INCIDENT_SEARCH_FIELDS: tuple[str, ...] = (
    "sys_id",
    "number",
    "short_description",
    "state",
    "priority",
    "sys_updated_on",
)


def display(record: dict[str, Any], field: str) -> str:
    """Display value of a field, tolerating both Table API shapes."""
    value = record.get(field)
    if isinstance(value, dict):
        value = value.get("display_value")
    return str(value) if value not in (None, "") else ""


def raw(record: dict[str, Any], field: str) -> str:
    """Raw (``value``) form of a field — e.g. sys_id needs this, not display."""
    value = record.get(field)
    if isinstance(value, dict):
        value = value.get("value")
    return str(value) if value not in (None, "") else ""


def map_note(row: dict[str, Any]) -> ContextNote:
    """One ``sys_journal_field`` row → ContextNote."""
    element = display(row, "element") or raw(row, "element")
    return ContextNote(
        author=display(row, "sys_created_by"),
        timestamp=display(row, "sys_created_on"),
        kind="comment" if element == "comments" else "work_note",
        text=display(row, "value"),
    )


def map_incident(
    record: dict[str, Any],
    journal_rows: list[dict[str, Any]],
    instance_url: str,
) -> ContextDocument:
    """Incident record + its journal rows → ContextDocument."""
    sys_id = raw(record, "sys_id") or display(record, "sys_id")
    number = display(record, "number")
    return ContextDocument(
        connector="servicenow",
        kind="incident",
        external_id=number or sys_id,
        title=display(record, "short_description"),
        url=f"{instance_url}/incident.do?sys_id={sys_id}" if sys_id else None,
        fields={f: display(record, f) for f in _CONTEXT_FIELDS if display(record, f)},
        notes=[map_note(row) for row in journal_rows],
    )


def map_kb_article(record: dict[str, Any], instance_url: str) -> ContextDocument:
    """KB article Table API record → ContextDocument (no journal notes)."""
    sys_id = raw(record, "sys_id") or display(record, "sys_id")
    number = display(record, "number")
    return ContextDocument(
        connector="servicenow",
        kind="kb_article",
        external_id=number or sys_id,
        title=display(record, "short_description"),
        url=f"{instance_url}/kb_view.do?sysparm_article={number}" if number else None,
        fields={f: display(record, f) for f in _KB_CONTEXT_FIELDS if display(record, f)},
        notes=[],
    )


def map_incident_search_hit(record: dict[str, Any], instance_url: str) -> SearchHit:
    """One incident Table API search row → SearchHit."""
    sys_id = raw(record, "sys_id") or display(record, "sys_id")
    number = display(record, "number")
    snippet = " · ".join(
        p
        for p in (
            display(record, "state"),
            display(record, "priority"),
            display(record, "sys_updated_on"),
        )
        if p
    )
    return SearchHit(
        connector="servicenow",
        kind="incident",
        external_id=number or sys_id,
        title=display(record, "short_description"),
        snippet=snippet,
        url=f"{instance_url}/incident.do?sys_id={sys_id}" if sys_id else None,
    )


def map_kb_search_hit(article: dict[str, Any], instance_url: str) -> SearchHit:
    """One Knowledge API search row → SearchHit. Tolerates missing keys."""
    number = str(article.get("number") or "")
    external_id = number or str(article.get("id") or "")
    return SearchHit(
        connector="servicenow",
        kind="kb_article",
        external_id=external_id,
        title=str(article.get("title") or ""),
        snippet=str(article.get("snippet") or ""),
        url=(
            f"{instance_url}/kb_view.do?sysparm_article={number}"
            if number
            else (str(article.get("link")) if article.get("link") else None)
        ),
    )
