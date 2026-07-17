"""Utilities for normalizing agent output into structured content metadata."""

from __future__ import annotations

import json
import re
from typing import Any

from ..models.ai_models import AgentContent, AgentContentFormat

_HTML_TAG_PATTERN = re.compile(r"</?[a-zA-Z][^>]*>")
_MARKDOWN_HEADING_PATTERN = re.compile(r"^\s{0,3}#{1,6}\s", flags=re.MULTILINE)
_MARKDOWN_LINK_PATTERN = re.compile(r"\[[^\]]+\]\([^\)]+\)")


def strip_html_wrappers(html: str) -> str:
    """Remove wrapping document tags and unsafe blocks from HTML content."""

    cleaned = re.sub(r"^\s*<!DOCTYPE[^>]*>", "", html, flags=re.IGNORECASE)
    body_match = re.search(r"<body[^>]*>(.*?)</body>", cleaned, flags=re.IGNORECASE | re.DOTALL)
    if body_match:
        cleaned = body_match.group(1)
    cleaned = re.sub(r"</?html[^>]*>", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"</?body[^>]*>", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"<script[\s\S]*?</script>", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"<style[\s\S]*?</style>", "", cleaned, flags=re.IGNORECASE)
    return cleaned.strip()


def detect_content_format(text: str) -> AgentContentFormat:
    """Infer the content format from simple heuristics."""

    stripped = text.strip()
    if not stripped:
        return AgentContentFormat.TEXT

    if stripped.startswith("{") or stripped.startswith("["):
        try:
            json.loads(stripped)
            return AgentContentFormat.JSON
        except json.JSONDecodeError:
            pass

    if _HTML_TAG_PATTERN.search(stripped):
        return AgentContentFormat.HTML

    if "```" in stripped or _MARKDOWN_HEADING_PATTERN.search(stripped):
        return AgentContentFormat.MARKDOWN

    if _MARKDOWN_LINK_PATTERN.search(stripped):
        return AgentContentFormat.MARKDOWN

    return AgentContentFormat.TEXT


def normalize_string_output(value: str) -> AgentContent:
    """Normalize a raw string into AgentContent with detected format."""

    fmt = detect_content_format(value)
    metadata: dict[str, Any] | None = None
    normalized = value.strip()

    if fmt == AgentContentFormat.HTML:
        normalized = strip_html_wrappers(normalized)
    elif fmt == AgentContentFormat.JSON:
        try:
            parsed = json.loads(normalized)
            normalized = json.dumps(parsed, indent=2, ensure_ascii=False)
        except Exception:
            metadata = {"json_parse_error": True}

    return AgentContent(content=normalized, format=fmt, metadata=metadata)


__all__ = [
    "AgentContent",
    "AgentContentFormat",
    "detect_content_format",
    "normalize_string_output",
    "strip_html_wrappers",
]
