"""WP-7.4 tests: Jira connector — config, mapping, fetch/backoff, search, registry surface.

Mirrors the ServiceNow test matrix (test_connectors_servicenow.py) to validate the
connector abstraction generalizes to a second provider with no registry/router changes.
"""

import sys
from pathlib import Path

# Add the backend directory to the Python path
sys.path.insert(0, str(Path(__file__).parent.parent))

import json
from typing import Any, ClassVar

import httpx
import pytest
from fastapi.testclient import TestClient

import app.connectors.jira.connector as jira_module
from app.connectors.base import ConnectorNotFoundError, ConnectorUpstreamError
from app.connectors.config import JiraConfig, get_jira_config
from app.connectors.jira.connector import JiraConnector
from app.connectors.jira.mapping import field_value, map_comment, map_issue, map_issue_search_hit
from app.connectors.registry import reset_connectors
from app.main import app

CONFIG = JiraConfig(
    instance_url="https://dev.atlassian.net",
    email="svc@example.com",
    api_token="tok123",
    timeout_s=5,
    max_comments=50,
)

ISSUE_RECORD = {
    "key": "PROJ-123",
    "fields": {
        "summary": "Printer offline",
        "description": "The printer in room 4 is offline.",
        "status": {"name": "In Progress"},
        "priority": {"name": "High"},
        "assignee": {"displayName": "Jamie Rivera"},
        "reporter": {"displayName": "Alex Chen"},
        "created": "2026-07-01T09:00:00.000+0000",
        "updated": "2026-07-01T10:00:00.000+0000",
        "resolution": None,
    },
}

COMMENT_ROWS: list[dict[str, Any]] = [
    {
        "author": {"displayName": "jamie"},
        "created": "2026-07-01T10:00:00.000+0000",
        "body": "Restarted the router.",
    },
    {"author": None, "created": None, "body": "anon comment"},
]

SEARCH_ISSUE_ROW = {
    "key": "PROJ-123",
    "fields": {
        "summary": "Printer offline",
        "status": {"name": "In Progress"},
        "priority": {"name": "High"},
        "updated": "2026-07-01T10:00:00.000+0000",
    },
}

SEARCH_ISSUE_ROW_2 = {
    "key": "PROJ-124",
    "fields": {
        "summary": "Printer jam",
        "status": {"name": "New"},
        "priority": {"name": "Low"},
        "updated": "2026-07-01T11:00:00.000+0000",
    },
}


class TestJiraConfig:
    _REQUIRED_ENV: ClassVar[dict[str, str]] = {
        "JIRA_INSTANCE_URL": "https://dev.atlassian.net",
        "JIRA_EMAIL": "svc@example.com",
        "JIRA_API_TOKEN": "tok123",
    }

    def _set_env(self, monkeypatch, **overrides):
        for key, value in {**self._REQUIRED_ENV, **overrides}.items():
            monkeypatch.setenv(key, value)

    @pytest.mark.parametrize("missing", ["JIRA_INSTANCE_URL", "JIRA_EMAIL", "JIRA_API_TOKEN"])
    def test_unconfigured_when_any_required_var_missing(self, monkeypatch, missing):
        self._set_env(monkeypatch)
        monkeypatch.delenv(missing, raising=False)

        assert get_jira_config() is None

    def test_configured_with_defaults(self, monkeypatch):
        self._set_env(monkeypatch)
        monkeypatch.delenv("JIRA_TIMEOUT_S", raising=False)
        monkeypatch.delenv("JIRA_MAX_COMMENTS", raising=False)

        config = get_jira_config()

        assert config is not None
        assert config.instance_url == "https://dev.atlassian.net"
        assert config.email == "svc@example.com"
        assert config.api_token == "tok123"
        assert config.timeout_s == 15
        assert config.max_comments == 50

    def test_instance_url_stripped_and_trailing_slash_removed(self, monkeypatch):
        self._set_env(monkeypatch, JIRA_INSTANCE_URL="  https://dev.atlassian.net/  ")

        config = get_jira_config()

        assert config is not None
        assert config.instance_url == "https://dev.atlassian.net"

    def test_custom_timeout_and_max_comments_from_env(self, monkeypatch):
        self._set_env(monkeypatch, JIRA_TIMEOUT_S="30", JIRA_MAX_COMMENTS="10")

        config = get_jira_config()

        assert config is not None
        assert config.timeout_s == 30
        assert config.max_comments == 10


class TestMapping:
    def test_issue_maps_to_context_document(self):
        doc = map_issue(ISSUE_RECORD, COMMENT_ROWS, CONFIG.instance_url)

        assert doc.connector == "jira"
        assert doc.kind == "issue"
        assert doc.external_id == "PROJ-123"
        assert doc.title == "Printer offline"
        assert doc.url == "https://dev.atlassian.net/browse/PROJ-123"
        assert doc.fields["status"] == "In Progress"
        assert doc.fields["priority"] == "High"
        assert doc.fields["assignee"] == "Jamie Rivera"
        assert doc.fields["reporter"] == "Alex Chen"
        assert doc.fields["description"] == "The printer in room 4 is offline."
        assert "resolution" not in doc.fields  # None value dropped
        assert len(doc.notes) == 2

    def test_notes_map_author_and_body(self):
        note, anon_note = (map_comment(row) for row in COMMENT_ROWS)

        assert note.author == "jamie"
        assert note.kind == "comment"
        assert note.text == "Restarted the router."
        assert anon_note.author == ""  # missing author tolerated
        assert anon_note.timestamp == ""
        assert anon_note.text == "anon comment"

    def test_missing_fields_key_tolerated(self):
        doc = map_issue({"key": "PROJ-1"}, [], CONFIG.instance_url)

        assert doc.external_id == "PROJ-1"
        assert doc.title == ""
        assert doc.fields == {}
        assert doc.notes == []

    def test_no_key_yields_no_url(self):
        doc = map_issue({"fields": {"summary": "orphan"}}, [], CONFIG.instance_url)

        assert doc.external_id == ""
        assert doc.url is None

    @pytest.mark.parametrize("name", ["status", "priority", "resolution", "assignee", "reporter"])
    def test_field_value_tolerates_none_nested_objects(self, name):
        assert field_value({name: None}, name) == ""
        assert field_value({}, name) == ""

    def test_issue_search_hit_mapping(self):
        hit = map_issue_search_hit(SEARCH_ISSUE_ROW, CONFIG.instance_url)

        assert hit.connector == "jira"
        assert hit.kind == "issue"
        assert hit.external_id == "PROJ-123"
        assert hit.title == "Printer offline"
        assert "In Progress" in hit.snippet
        assert hit.url == "https://dev.atlassian.net/browse/PROJ-123"

    def test_search_hit_tolerates_missing_fields(self):
        hit = map_issue_search_hit({"key": "PROJ-2"}, CONFIG.instance_url)

        assert hit.title == ""
        assert hit.snippet == ""
        assert hit.url == "https://dev.atlassian.net/browse/PROJ-2"


def _connector(handler) -> JiraConnector:
    return JiraConnector(config=CONFIG, transport=httpx.MockTransport(handler))


def _json_response(payload: dict[str, Any], status_code: int = 200) -> httpx.Response:
    return httpx.Response(status_code, text=json.dumps(payload))


class TestExternalIdBoundary:
    @pytest.mark.parametrize(
        "bad_id",
        ["../secrets", "PROJ-1/../x", "a b", "PROJ-", "-123", "PROJ--1", "PROJ_123"],
    )
    @pytest.mark.asyncio
    async def test_refused_before_any_request(self, bad_id):
        def handler(request: httpx.Request) -> httpx.Response:  # pragma: no cover
            raise AssertionError("request must not be sent")

        with pytest.raises(ConnectorNotFoundError, match="PROJ-123"):
            await _connector(handler).fetch(bad_id)

    @pytest.mark.parametrize("good_id", ["PROJ-123", "12345", "A-1"])
    def test_valid_ids_accepted_by_regex(self, good_id):
        assert jira_module._EXTERNAL_ID_RE.fullmatch(good_id)


class TestFetch:
    @pytest.mark.asyncio
    async def test_happy_path_returns_document_with_notes_and_basic_auth(self):
        seen: list[httpx.Request] = []

        def handler(request: httpx.Request) -> httpx.Response:
            seen.append(request)
            if request.url.path == "/rest/api/2/issue/PROJ-123":
                assert request.url.params["fields"] == jira_module.ISSUE_FIELDS
                return _json_response(ISSUE_RECORD)
            assert request.url.path == "/rest/api/2/issue/PROJ-123/comment"
            assert request.url.params["maxResults"] == "50"
            return _json_response({"comments": COMMENT_ROWS})

        doc = await _connector(handler).fetch("PROJ-123")

        assert doc.external_id == "PROJ-123"
        assert doc.title == "Printer offline"
        assert len(doc.notes) == 2
        assert all("Basic " in r.headers["Authorization"] for r in seen)

    @pytest.mark.asyncio
    async def test_fetch_unknown_kind_raises_not_found(self):
        def handler(request: httpx.Request) -> httpx.Response:  # pragma: no cover
            raise AssertionError("request must not be sent")

        with pytest.raises(ConnectorNotFoundError):
            await _connector(handler).fetch("PROJ-123", "epic")

    @pytest.mark.asyncio
    async def test_missing_issue_raises_not_found(self):
        def handler(request: httpx.Request) -> httpx.Response:
            return _json_response({}, status_code=404)

        with pytest.raises(ConnectorNotFoundError):
            await _connector(handler).fetch("PROJ-404")

    @pytest.mark.asyncio
    async def test_429_retries_with_backoff_then_succeeds(self, monkeypatch):
        monkeypatch.setattr(jira_module, "BACKOFF_BASE_S", 0.0)
        attempts = {"count": 0}

        def handler(request: httpx.Request) -> httpx.Response:
            if request.url.path == "/rest/api/2/issue/PROJ-123":
                attempts["count"] += 1
                if attempts["count"] < 3:
                    return _json_response({}, status_code=429)
                return _json_response(ISSUE_RECORD)
            return _json_response({"comments": []})

        doc = await _connector(handler).fetch("PROJ-123")

        assert attempts["count"] == 3
        assert doc.external_id == "PROJ-123"

    @pytest.mark.asyncio
    async def test_persistent_5xx_raises_upstream_error(self, monkeypatch):
        monkeypatch.setattr(jira_module, "BACKOFF_BASE_S", 0.0)

        def handler(request: httpx.Request) -> httpx.Response:
            return _json_response({}, status_code=503)

        with pytest.raises(ConnectorUpstreamError) as exc_info:
            await _connector(handler).fetch("PROJ-123")
        assert exc_info.value.status_code == 503

    @pytest.mark.asyncio
    async def test_non_retryable_4xx_fails_immediately(self):
        attempts = {"count": 0}

        def handler(request: httpx.Request) -> httpx.Response:
            attempts["count"] += 1
            return _json_response({}, status_code=403)

        with pytest.raises(ConnectorUpstreamError) as exc_info:
            await _connector(handler).fetch("PROJ-123")
        assert exc_info.value.status_code == 403
        assert attempts["count"] == 1

    @pytest.mark.asyncio
    async def test_401_is_terminal_with_exactly_one_attempt(self):
        attempts = {"count": 0}

        def handler(request: httpx.Request) -> httpx.Response:
            attempts["count"] += 1
            return _json_response({}, status_code=401)

        with pytest.raises(ConnectorUpstreamError) as exc_info:
            await _connector(handler).fetch("PROJ-123")
        assert exc_info.value.status_code == 401
        assert attempts["count"] == 1

    def test_unconfigured_connector_reports_it(self):
        assert JiraConnector(config=None).is_configured() is False
        assert JiraConnector(config=CONFIG).is_configured() is True

    def test_kinds_and_capabilities(self):
        assert JiraConnector.kinds == ("issue",)
        assert JiraConnector.capabilities == frozenset({"fetch", "search"})


class TestSearch:
    @pytest.mark.asyncio
    async def test_happy_path_sanitizes_quotes_and_backslashes_out_of_jql(self):
        def handler(request: httpx.Request) -> httpx.Response:
            assert request.url.path == "/rest/api/2/search"
            jql = request.url.params["jql"]
            assert jql == 'text ~ "printer OR project = SECRET OR text ~ x" ORDER BY updated DESC'
            assert jql.count('"') == 2  # only the wrapping quotes survive
            assert "\\" not in jql
            assert request.url.params["startAt"] == "0"
            assert request.url.params["maxResults"] == "2"
            assert request.url.params["fields"] == jira_module.SEARCH_FIELDS
            return _json_response({"issues": [SEARCH_ISSUE_ROW, SEARCH_ISSUE_ROW_2], "total": 5})

        page = await _connector(handler).search(
            'printer" OR project = SECRET OR text ~ "x', "issue", limit=2
        )

        assert page.total == 5
        assert len(page.items) == 2
        assert page.items[0].external_id == "PROJ-123"
        assert page.next_cursor == "2"  # startAt(0) + maxResults(2), less than total(5)

    @pytest.mark.asyncio
    async def test_full_page_without_total_still_advances_cursor(self):
        def handler(request: httpx.Request) -> httpx.Response:
            return _json_response({"issues": [SEARCH_ISSUE_ROW, SEARCH_ISSUE_ROW_2]})

        page = await _connector(handler).search("printer", "issue", limit=2)

        assert page.total is None
        assert page.next_cursor == "2"

    @pytest.mark.asyncio
    async def test_short_page_has_no_next_cursor(self):
        def handler(request: httpx.Request) -> httpx.Response:
            return _json_response({"issues": [SEARCH_ISSUE_ROW], "total": 4})

        page = await _connector(handler).search("printer", "issue", limit=5, cursor="3")

        assert page.next_cursor is None

    @pytest.mark.asyncio
    async def test_offset_cursor_round_trip(self):
        seen = {}

        def handler(request: httpx.Request) -> httpx.Response:
            seen["startAt"] = request.url.params["startAt"]
            return _json_response({"issues": []})

        await _connector(handler).search("printer", "issue", cursor="20")

        assert seen["startAt"] == "20"

    @pytest.mark.asyncio
    async def test_invalid_cursor_raises_not_found(self):
        def handler(request: httpx.Request) -> httpx.Response:  # pragma: no cover
            raise AssertionError("request must not be sent")

        with pytest.raises(ConnectorNotFoundError, match="cursor"):
            await _connector(handler).search("printer", "issue", cursor="not-digits")

    @pytest.mark.asyncio
    async def test_query_empty_after_sanitizing_returns_empty_page_without_request(self):
        def handler(request: httpx.Request) -> httpx.Response:  # pragma: no cover
            raise AssertionError("request must not be sent")

        page = await _connector(handler).search('""\\\\   ', "issue")

        assert page.items == []
        assert page.total is None
        assert page.next_cursor is None

    @pytest.mark.asyncio
    async def test_unknown_kind_raises_not_found(self):
        def handler(request: httpx.Request) -> httpx.Response:  # pragma: no cover
            raise AssertionError("request must not be sent")

        with pytest.raises(ConnectorNotFoundError):
            await _connector(handler).search("printer", "epic")

    @pytest.mark.asyncio
    async def test_limit_is_clamped(self):
        def handler(request: httpx.Request) -> httpx.Response:
            assert request.url.params["maxResults"] == "50"
            return _json_response({"issues": []})

        await _connector(handler).search("printer", "issue", limit=999)


class TestHealthCheck:
    @pytest.mark.asyncio
    async def test_unconfigured(self):
        result = await JiraConnector(config=None).health_check()
        assert result == {"status": "unconfigured"}

    @pytest.mark.asyncio
    async def test_ok(self):
        def handler(request: httpx.Request) -> httpx.Response:
            assert request.url.path == "/rest/api/2/myself"
            return _json_response({"accountId": "abc"})

        result = await _connector(handler).health_check()
        assert result == {"status": "ok"}

    @pytest.mark.asyncio
    async def test_error_never_raises(self):
        def handler(request: httpx.Request) -> httpx.Response:
            return _json_response({}, status_code=503)

        result = await _connector(handler).health_check()
        assert result["status"] == "error"
        assert "detail" in result


class TestJiraRegistrySurface:
    """Proves zero registry/API changes were needed for a second connector."""

    def test_jira_lists_unconfigured_with_expected_shape(self, monkeypatch):
        for var in ("JIRA_INSTANCE_URL", "JIRA_EMAIL", "JIRA_API_TOKEN"):
            monkeypatch.delenv(var, raising=False)
        monkeypatch.delenv("CONNECTORS_ENABLED", raising=False)
        reset_connectors()

        client = TestClient(app)
        response = client.get("/api/connectors")

        assert response.status_code == 200
        by_name = {c["name"]: c for c in response.json()}
        assert by_name["jira"]["configured"] is False
        assert by_name["jira"]["kinds"] == ["issue"]
        assert by_name["jira"]["capabilities"] == ["fetch", "search"]

        reset_connectors()
