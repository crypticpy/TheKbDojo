import pytest

from app.ai.output_normalizer import detect_content_format, normalize_string_output
from app.models.ai_models import AgentContentFormat


@pytest.mark.parametrize(
    "value,expected",
    [
        ("<div><p>Hello</p></div>", AgentContentFormat.HTML),
        ("# Heading", AgentContentFormat.MARKDOWN),
        ('{"key": 1}', AgentContentFormat.JSON),
        ("plain text", AgentContentFormat.TEXT),
    ],
)
def test_detect_content_format(value: str, expected: AgentContentFormat) -> None:
    assert detect_content_format(value) == expected


def test_normalize_html_strips_wrappers() -> None:
    raw = "<html><body><h1>Title</h1><p>Body</p></body></html>"
    normalized = normalize_string_output(raw)
    assert normalized.format == AgentContentFormat.HTML
    assert normalized.content == "<h1>Title</h1><p>Body</p>"


def test_normalize_markdown_preserves_text() -> None:
    raw = "## Heading\n\n- item"  # recognized as markdown
    normalized = normalize_string_output(raw)
    assert normalized.format == AgentContentFormat.MARKDOWN
    assert normalized.content == raw.strip()


def test_normalize_json_pretty_prints() -> None:
    raw = '{"key": "value"}'
    normalized = normalize_string_output(raw)
    assert normalized.format == AgentContentFormat.JSON
    assert normalized.content == '{\n  "key": "value"\n}'
    assert normalized.metadata is None


def test_normalize_invalid_json_sets_metadata() -> None:
    raw = "{invalid json}"
    normalized = normalize_string_output(raw)
    assert normalized.format == AgentContentFormat.TEXT
    assert normalized.metadata is None
