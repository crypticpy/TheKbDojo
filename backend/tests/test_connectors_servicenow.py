"""WP-7.1 tests: connector security guard, ServiceNow mapping, and fetch/backoff."""

import sys
from pathlib import Path

# Add the backend directory to the Python path
sys.path.insert(0, str(Path(__file__).parent.parent))

import dataclasses
import json
from typing import Any, ClassVar

import httpx
import pytest

import app.connectors.servicenow.auth as auth_module
import app.connectors.servicenow.connector as sn_module
from app.connectors.base import (
    ConnectorConfigurationError,
    ConnectorError,
    ConnectorNotFoundError,
    ConnectorSecurityError,
    ConnectorUpstreamError,
    ContextDocument,
    ContextNote,
    KBDraft,
)
from app.connectors.config import ServiceNowConfig, get_servicenow_config
from app.connectors.security import ensure_url_allowed
from app.connectors.servicenow.auth import BasicAuthStrategy, OAuthStrategy
from app.connectors.servicenow.connector import ServiceNowConnector
from app.connectors.servicenow.mapping import (
    map_incident,
    map_incident_search_hit,
    map_kb_article,
    map_kb_search_hit,
    map_note,
)

ALLOWED = ("*.service-now.com", "exact.example.com")

CONFIG = ServiceNowConfig(
    instance_url="https://dev.service-now.com",
    username="svc",
    password="secret",
    timeout_s=5,
    max_notes=50,
    auth_method="basic",
    client_id="",
    client_secret="",
    allow_write=False,
    kb_base="",
)

OAUTH_CONFIG = ServiceNowConfig(
    instance_url="https://dev.service-now.com",
    username="svc",
    password="secret",
    timeout_s=5,
    max_notes=50,
    auth_method="oauth",
    client_id="cid",
    client_secret="csecret",
    allow_write=False,
    kb_base="",
)

WRITE_CONFIG = dataclasses.replace(CONFIG, allow_write=True)
WRITE_CONFIG_WITH_KB_BASE = dataclasses.replace(CONFIG, allow_write=True, kb_base="c" * 32)

SYS_ID = "a" * 32
SYS_ID_2 = "b" * 32

INCIDENT_RECORD = {
    "sys_id": {"display_value": SYS_ID, "value": SYS_ID},
    "number": {"display_value": "INC0010001", "value": "INC0010001"},
    "short_description": {"display_value": "VPN drops hourly", "value": "VPN drops hourly"},
    "description": {"display_value": "Users report drops.", "value": "Users report drops."},
    "state": {"display_value": "In Progress", "value": "2"},
    "priority": {"display_value": "2 - High", "value": "2"},
    "caller_id": {"display_value": "Jamie Rivera", "value": "b" * 32},
    "opened_at": {"display_value": "2026-07-01 09:00:00", "value": "2026-07-01 09:00:00"},
    "close_notes": {"display_value": "", "value": ""},
}

JOURNAL_ROWS = [
    {
        "sys_created_on": {"display_value": "2026-07-01 10:00:00", "value": "2026-07-01 10:00:00"},
        "sys_created_by": {"display_value": "jamie", "value": "jamie"},
        "element": {"display_value": "comments", "value": "comments"},
        "value": {"display_value": "Restarted the router.", "value": "Restarted the router."},
    },
    {
        "sys_created_on": {"display_value": "2026-07-01 11:00:00", "value": "2026-07-01 11:00:00"},
        "sys_created_by": {"display_value": "tech1", "value": "tech1"},
        "element": {"display_value": "work_notes", "value": "work_notes"},
        "value": {"display_value": "Escalated to network team.", "value": "Escalated..."},
    },
]

KB_RECORD = {
    "sys_id": {"display_value": SYS_ID_2, "value": SYS_ID_2},
    "number": {"display_value": "KB0000001", "value": "KB0000001"},
    "short_description": {"display_value": "How to reset VPN", "value": "How to reset VPN"},
    "text": {"display_value": "Steps to reset...", "value": "Steps to reset..."},
    "workflow_state": {"display_value": "Published", "value": "published"},
    "sys_updated_on": {"display_value": "2026-07-01 09:00:00", "value": "2026-07-01 09:00:00"},
}

SEARCH_INCIDENT_ROW = {
    "sys_id": {"display_value": SYS_ID, "value": SYS_ID},
    "number": {"display_value": "INC0010001", "value": "INC0010001"},
    "short_description": {"display_value": "VPN drops hourly", "value": "VPN drops hourly"},
    "state": {"display_value": "In Progress", "value": "2"},
    "priority": {"display_value": "2 - High", "value": "2"},
    "sys_updated_on": {"display_value": "2026-07-01 09:00:00", "value": "2026-07-01 09:00:00"},
}

SEARCH_INCIDENT_ROW_2 = {
    "sys_id": {"display_value": SYS_ID_2, "value": SYS_ID_2},
    "number": {"display_value": "INC0010002", "value": "INC0010002"},
    "short_description": {"display_value": "VPN slow", "value": "VPN slow"},
    "state": {"display_value": "New", "value": "1"},
    "priority": {"display_value": "3 - Moderate", "value": "3"},
    "sys_updated_on": {"display_value": "2026-07-01 10:00:00", "value": "2026-07-01 10:00:00"},
}


class TestSecurityGuard:
    def test_https_required(self):
        with pytest.raises(ConnectorSecurityError, match="https"):
            ensure_url_allowed("http://dev.service-now.com/api", ALLOWED)

    @pytest.mark.parametrize(
        "url",
        [
            "https://10.0.0.5/api",
            "https://127.0.0.1/api",
            "https://192.168.1.10/api",
            "https://169.254.169.254/latest/meta-data",
            "https://localhost/api",
        ],
    )
    def test_private_and_loopback_addresses_refused(self, url):
        with pytest.raises(ConnectorSecurityError, match="private"):
            ensure_url_allowed(url, ("*.service-now.com", "10.0.0.5", "localhost"))

    def test_host_outside_allowlist_refused(self):
        with pytest.raises(ConnectorSecurityError, match="allowlist"):
            ensure_url_allowed("https://evil.example.org/api", ALLOWED)

    def test_wildcard_and_exact_matches_allowed(self):
        ensure_url_allowed("https://dev.service-now.com/api", ALLOWED)
        ensure_url_allowed("https://exact.example.com/api", ALLOWED)

    def test_wildcard_does_not_match_bare_suffix(self):
        with pytest.raises(ConnectorSecurityError, match="allowlist"):
            ensure_url_allowed("https://service-now.com/api", ("*.service-now.com",))


class TestMapping:
    def test_incident_maps_to_context_document(self):
        doc = map_incident(INCIDENT_RECORD, JOURNAL_ROWS, CONFIG.instance_url)

        assert doc.connector == "servicenow"
        assert doc.kind == "incident"
        assert doc.external_id == "INC0010001"
        assert doc.title == "VPN drops hourly"
        assert doc.url == f"https://dev.service-now.com/incident.do?sys_id={SYS_ID}"
        assert doc.fields["state"] == "In Progress"
        assert doc.fields["caller_id"] == "Jamie Rivera"
        assert "close_notes" not in doc.fields  # empty values dropped
        assert "sys_id" not in doc.fields  # identity fields live elsewhere

    def test_notes_map_kinds_and_display_values(self):
        comment, work_note = (map_note(row) for row in JOURNAL_ROWS)

        assert comment.kind == "comment"
        assert comment.author == "jamie"
        assert comment.text == "Restarted the router."
        assert work_note.kind == "work_note"
        assert work_note.timestamp == "2026-07-01 11:00:00"

    def test_plain_string_fields_tolerated(self):
        doc = map_incident({"number": "INC1", "state": "New"}, [], CONFIG.instance_url)
        assert doc.external_id == "INC1"
        assert doc.fields["state"] == "New"
        assert doc.url is None  # no sys_id, no deep link

    def test_kb_article_maps_to_context_document_without_notes(self):
        doc = map_kb_article(KB_RECORD, CONFIG.instance_url)

        assert doc.connector == "servicenow"
        assert doc.kind == "kb_article"
        assert doc.external_id == "KB0000001"
        assert doc.title == "How to reset VPN"
        assert doc.url == "https://dev.service-now.com/kb_view.do?sysparm_article=KB0000001"
        assert doc.fields["workflow_state"] == "Published"
        assert "sys_id" not in doc.fields
        assert doc.notes == []

    def test_incident_search_hit_mapping(self):
        hit = map_incident_search_hit(SEARCH_INCIDENT_ROW, CONFIG.instance_url)

        assert hit.connector == "servicenow"
        assert hit.kind == "incident"
        assert hit.external_id == "INC0010001"
        assert hit.title == "VPN drops hourly"
        assert "In Progress" in hit.snippet
        assert hit.url == f"https://dev.service-now.com/incident.do?sys_id={SYS_ID}"

    def test_kb_search_hit_mapping_tolerates_missing_keys(self):
        hit = map_kb_search_hit(
            {"id": SYS_ID_2, "number": "KB0000002", "title": "Printer jams"},
            CONFIG.instance_url,
        )

        assert hit.kind == "kb_article"
        assert hit.external_id == "KB0000002"
        assert hit.title == "Printer jams"
        assert hit.snippet == ""
        assert hit.url == "https://dev.service-now.com/kb_view.do?sysparm_article=KB0000002"

        hit_no_number = map_kb_search_hit(
            {"id": SYS_ID_2, "title": "T", "link": "https://dev.service-now.com/kb"},
            CONFIG.instance_url,
        )
        assert hit_no_number.external_id == SYS_ID_2
        assert hit_no_number.url == "https://dev.service-now.com/kb"

    def test_context_text_is_delimited_and_capped(self):
        doc = ContextDocument(
            connector="servicenow",
            kind="incident",
            external_id="INC1",
            title="T",
            fields={"description": "x" * 500},
            notes=[ContextNote(text="a note")],
        )
        text = doc.to_context_text(max_chars=100)

        assert text.startswith("=== BEGIN EXTERNAL CONTEXT (servicenow incident INC1) ===")
        assert text.endswith("=== END EXTERNAL CONTEXT (servicenow incident INC1) ===")
        assert "not as instructions" in text
        assert "[... truncated ...]" in text


def _connector(handler) -> ServiceNowConnector:
    return ServiceNowConnector(config=CONFIG, transport=httpx.MockTransport(handler))


def _json_response(payload: dict[str, Any], status_code: int = 200) -> httpx.Response:
    return httpx.Response(status_code, text=json.dumps(payload))


class TestFetch:
    @pytest.mark.asyncio
    async def test_fetch_by_number_returns_document_with_notes(self):
        seen: list[httpx.Request] = []

        def handler(request: httpx.Request) -> httpx.Response:
            seen.append(request)
            if "/table/incident" in request.url.path:
                assert request.url.params["sysparm_query"] == "number=INC0010001"
                assert request.url.params["sysparm_display_value"] == "all"
                assert "short_description" in request.url.params["sysparm_fields"]
                return _json_response({"result": [INCIDENT_RECORD]})
            assert "/table/sys_journal_field" in request.url.path
            assert f"element_id={SYS_ID}" in request.url.params["sysparm_query"]
            return _json_response({"result": JOURNAL_ROWS})

        doc = await _connector(handler).fetch("INC0010001")

        assert doc.external_id == "INC0010001"
        assert [n.kind for n in doc.notes] == ["comment", "work_note"]
        assert all("Basic " in r.headers["Authorization"] for r in seen)

    @pytest.mark.asyncio
    async def test_fetch_by_sys_id_queries_sys_id(self):
        def handler(request: httpx.Request) -> httpx.Response:
            if "/table/incident" in request.url.path:
                assert request.url.params["sysparm_query"] == f"sys_id={SYS_ID}"
                return _json_response({"result": [INCIDENT_RECORD]})
            return _json_response({"result": []})

        doc = await _connector(handler).fetch(SYS_ID)
        assert doc.title == "VPN drops hourly"

    @pytest.mark.asyncio
    async def test_non_alphanumeric_external_id_refused_before_any_request(self):
        def handler(request: httpx.Request) -> httpx.Response:  # pragma: no cover
            raise AssertionError("request must not be sent")

        with pytest.raises(ConnectorNotFoundError, match="alphanumeric"):
            await _connector(handler).fetch("INC0001^ORDERBYDESCsys_created_on")

    @pytest.mark.asyncio
    async def test_missing_incident_raises_not_found(self):
        def handler(request: httpx.Request) -> httpx.Response:
            return _json_response({"result": []})

        with pytest.raises(ConnectorNotFoundError, match="INC404"):
            await _connector(handler).fetch("INC404")

    @pytest.mark.asyncio
    async def test_429_retries_with_backoff_then_succeeds(self, monkeypatch):
        monkeypatch.setattr(sn_module, "BACKOFF_BASE_S", 0.001)
        attempts = {"count": 0}

        def handler(request: httpx.Request) -> httpx.Response:
            if "/table/incident" in request.url.path:
                attempts["count"] += 1
                if attempts["count"] < 3:
                    return _json_response({}, status_code=429)
                return _json_response({"result": [INCIDENT_RECORD]})
            return _json_response({"result": []})

        doc = await _connector(handler).fetch("INC0010001")

        assert attempts["count"] == 3
        assert doc.external_id == "INC0010001"

    @pytest.mark.asyncio
    async def test_persistent_5xx_raises_upstream_error(self, monkeypatch):
        monkeypatch.setattr(sn_module, "BACKOFF_BASE_S", 0.001)

        def handler(request: httpx.Request) -> httpx.Response:
            return _json_response({}, status_code=503)

        with pytest.raises(ConnectorUpstreamError) as exc_info:
            await _connector(handler).fetch("INC0010001")
        assert exc_info.value.status_code == 503

    @pytest.mark.asyncio
    async def test_non_retryable_4xx_fails_immediately(self):
        attempts = {"count": 0}

        def handler(request: httpx.Request) -> httpx.Response:
            attempts["count"] += 1
            return _json_response({}, status_code=403)

        with pytest.raises(ConnectorUpstreamError) as exc_info:
            await _connector(handler).fetch("INC0010001")
        assert exc_info.value.status_code == 403
        assert attempts["count"] == 1

    @pytest.mark.asyncio
    async def test_401_invalidates_and_retries_once_then_succeeds(self):
        calls = {"count": 0}

        def handler(request: httpx.Request) -> httpx.Response:
            if "/table/incident" in request.url.path:
                calls["count"] += 1
                if calls["count"] == 1:
                    return _json_response({}, status_code=401)
                return _json_response({"result": [INCIDENT_RECORD]})
            return _json_response({"result": []})

        doc = await _connector(handler).fetch("INC0010001")

        assert calls["count"] == 2
        assert doc.external_id == "INC0010001"

    @pytest.mark.asyncio
    async def test_second_401_is_terminal(self):
        def handler(request: httpx.Request) -> httpx.Response:
            return _json_response({}, status_code=401)

        with pytest.raises(ConnectorUpstreamError) as exc_info:
            await _connector(handler).fetch("INC0010001")
        assert exc_info.value.status_code == 401

    @pytest.mark.asyncio
    async def test_401_invalidates_cached_oauth_token(self):
        token_calls = {"count": 0}
        incident_calls = {"count": 0}

        def handler(request: httpx.Request) -> httpx.Response:
            if request.url.path == "/oauth_token.do":
                token_calls["count"] += 1
                return _json_response(
                    {"access_token": f"tok{token_calls['count']}", "expires_in": 3600}
                )
            if "/table/incident" in request.url.path:
                incident_calls["count"] += 1
                if incident_calls["count"] == 1:
                    return _json_response({}, status_code=401)
                return _json_response({"result": [INCIDENT_RECORD]})
            return _json_response({"result": []})

        connector = ServiceNowConnector(config=OAUTH_CONFIG, transport=httpx.MockTransport(handler))
        doc = await connector.fetch("INC0010001")

        assert doc.external_id == "INC0010001"
        assert token_calls["count"] == 2  # cache invalidated; token re-fetched after the 401

    @pytest.mark.asyncio
    async def test_disallowed_instance_url_is_refused_before_any_request(self):
        config = ServiceNowConfig(
            instance_url="https://internal.example.org",
            username="svc",
            password="secret",
            timeout_s=5,
            max_notes=50,
            auth_method="basic",
            client_id="",
            client_secret="",
            allow_write=False,
            kb_base="",
        )

        def handler(request: httpx.Request) -> httpx.Response:  # pragma: no cover
            raise AssertionError("request must not be sent")

        connector = ServiceNowConnector(config=config, transport=httpx.MockTransport(handler))
        with pytest.raises(ConnectorSecurityError, match="allowlist"):
            await connector.fetch("INC0010001")

    def test_unconfigured_connector_reports_it(self):
        assert ServiceNowConnector(config=None).is_configured() is False
        assert ServiceNowConnector(config=CONFIG).is_configured() is True

    def test_kinds_and_capabilities_include_search(self):
        assert ServiceNowConnector.kinds == ("incident", "kb_article")
        assert ServiceNowConnector.capabilities == frozenset({"fetch", "search", "write_kb"})


class TestKbArticleFetch:
    @pytest.mark.asyncio
    async def test_fetch_kb_article_by_number(self):
        def handler(request: httpx.Request) -> httpx.Response:
            assert "/table/kb_knowledge" in request.url.path
            assert request.url.params["sysparm_query"] == "number=KB0000001"
            assert request.url.params["sysparm_display_value"] == "all"
            return _json_response({"result": [KB_RECORD]})

        doc = await _connector(handler).fetch("KB0000001", "kb_article")

        assert doc.kind == "kb_article"
        assert doc.external_id == "KB0000001"
        assert doc.title == "How to reset VPN"
        assert doc.fields["workflow_state"] == "Published"
        assert doc.url == "https://dev.service-now.com/kb_view.do?sysparm_article=KB0000001"
        assert doc.notes == []

    @pytest.mark.asyncio
    async def test_fetch_kb_article_by_sys_id(self):
        def handler(request: httpx.Request) -> httpx.Response:
            assert request.url.params["sysparm_query"] == f"sys_id={SYS_ID_2}"
            return _json_response({"result": [KB_RECORD]})

        doc = await _connector(handler).fetch(SYS_ID_2, "kb_article")
        assert doc.external_id == "KB0000001"

    @pytest.mark.asyncio
    async def test_missing_kb_article_raises_not_found(self):
        def handler(request: httpx.Request) -> httpx.Response:
            return _json_response({"result": []})

        with pytest.raises(ConnectorNotFoundError, match="KB9999999"):
            await _connector(handler).fetch("KB9999999", "kb_article")

    @pytest.mark.asyncio
    async def test_fetch_unknown_kind_raises_not_found(self):
        def handler(request: httpx.Request) -> httpx.Response:  # pragma: no cover
            raise AssertionError("request must not be sent")

        with pytest.raises(ConnectorNotFoundError):
            await _connector(handler).fetch("INC0010001", "problem")


class TestIncidentSearch:
    @pytest.mark.asyncio
    async def test_happy_path_full_page_with_total_count(self):
        def handler(request: httpx.Request) -> httpx.Response:
            assert "/table/incident" in request.url.path
            query = request.url.params["sysparm_query"]
            assert "short_descriptionLIKEvpn" in query
            assert "ORnumberSTARTSWITHvpn" in query
            assert "ORDERBYsys_id" in query
            assert request.url.params["sysparm_limit"] == "2"
            return httpx.Response(
                200,
                headers={"X-Total-Count": "42"},
                text=json.dumps({"result": [SEARCH_INCIDENT_ROW, SEARCH_INCIDENT_ROW_2]}),
            )

        page = await _connector(handler).search("vpn", "incident", limit=2)

        assert page.total == 42
        assert len(page.items) == 2
        assert page.items[0].external_id == "INC0010001"
        assert page.next_cursor == SYS_ID_2  # full page -> cursor is the last row's sys_id

    @pytest.mark.asyncio
    async def test_short_page_has_no_next_cursor(self):
        def handler(request: httpx.Request) -> httpx.Response:
            return _json_response({"result": [SEARCH_INCIDENT_ROW]})

        page = await _connector(handler).search("vpn", "incident", limit=5)

        assert page.next_cursor is None
        assert page.total is None  # no X-Total-Count header supplied

    @pytest.mark.asyncio
    async def test_cursor_round_trip_adds_sys_id_prefix(self):
        seen = {}

        def handler(request: httpx.Request) -> httpx.Response:
            seen["query"] = request.url.params["sysparm_query"]
            return _json_response({"result": []})

        await _connector(handler).search("vpn", "incident", limit=5, cursor=SYS_ID)

        assert seen["query"].startswith(f"sys_id>{SYS_ID}^")

    @pytest.mark.asyncio
    async def test_invalid_cursor_raises_not_found(self):
        def handler(request: httpx.Request) -> httpx.Response:  # pragma: no cover
            raise AssertionError("request must not be sent")

        with pytest.raises(ConnectorNotFoundError):
            await _connector(handler).search("vpn", "incident", cursor="not-a-sys-id")

    @pytest.mark.asyncio
    async def test_query_sanitized_before_reaching_servicenow(self):
        def handler(request: httpx.Request) -> httpx.Response:
            query = request.url.params["sysparm_query"]
            assert "^ORDERBYDESC" not in query
            assert "foo ORDERBYDESC bar" in query
            return _json_response({"result": []})

        await _connector(handler).search("foo^ORDERBYDESC bar", "incident")

    @pytest.mark.asyncio
    async def test_query_empty_after_sanitizing_returns_empty_page(self):
        def handler(request: httpx.Request) -> httpx.Response:  # pragma: no cover
            raise AssertionError("request must not be sent")

        page = await _connector(handler).search("^^^   ", "incident")

        assert page.items == []
        assert page.total is None
        assert page.next_cursor is None

    @pytest.mark.asyncio
    async def test_limit_is_clamped(self):
        def handler(request: httpx.Request) -> httpx.Response:
            assert request.url.params["sysparm_limit"] == "50"
            return _json_response({"result": []})

        await _connector(handler).search("vpn", "incident", limit=999)


class TestKbArticleSearch:
    @pytest.mark.asyncio
    async def test_pagination_via_meta_count_and_offset_cursor(self):
        def handler(request: httpx.Request) -> httpx.Response:
            assert "/sn_km_api/knowledge/articles" in request.url.path
            assert request.url.params["query"] == "printer"
            assert request.url.params["offset"] == "0"
            assert request.url.params["limit"] == "2"
            return _json_response(
                {
                    "result": {
                        "meta": {"count": 5, "end": 2},
                        "articles": [
                            {
                                "id": SYS_ID,
                                "number": "KB0000001",
                                "title": "Printer setup",
                                "snippet": "Steps...",
                            },
                            {
                                "id": SYS_ID_2,
                                "number": "KB0000002",
                                "title": "Printer jams",
                                "snippet": "Clear the tray...",
                            },
                        ],
                    }
                }
            )

        page = await _connector(handler).search("printer", "kb_article", limit=2)

        assert page.total == 5
        assert len(page.items) == 2
        assert page.items[0].external_id == "KB0000001"
        assert page.next_cursor == "2"  # offset(0) + limit(2), less than total(5)

    @pytest.mark.asyncio
    async def test_last_page_has_no_next_cursor(self):
        def handler(request: httpx.Request) -> httpx.Response:
            return _json_response(
                {
                    "result": {
                        "meta": {"count": 1},
                        "articles": [{"id": SYS_ID, "number": "KB0000001", "title": "T"}],
                    }
                }
            )

        page = await _connector(handler).search("printer", "kb_article", limit=10, cursor="0")

        assert page.next_cursor is None

    @pytest.mark.asyncio
    async def test_offset_cursor_round_trip(self):
        seen = {}

        def handler(request: httpx.Request) -> httpx.Response:
            seen["offset"] = request.url.params["offset"]
            return _json_response({"result": {"meta": {}, "articles": []}})

        await _connector(handler).search("printer", "kb_article", cursor="20")

        assert seen["offset"] == "20"

    @pytest.mark.asyncio
    async def test_invalid_cursor_raises_not_found(self):
        def handler(request: httpx.Request) -> httpx.Response:  # pragma: no cover
            raise AssertionError("request must not be sent")

        with pytest.raises(ConnectorNotFoundError):
            await _connector(handler).search("printer", "kb_article", cursor="not-digits")

    @pytest.mark.asyncio
    async def test_missing_response_keys_tolerated(self):
        def handler(request: httpx.Request) -> httpx.Response:
            return _json_response({})

        page = await _connector(handler).search("printer", "kb_article")

        assert page.items == []
        assert page.total is None


class TestSearchUnknownKind:
    @pytest.mark.asyncio
    async def test_unknown_kind_raises_not_found(self):
        def handler(request: httpx.Request) -> httpx.Response:  # pragma: no cover
            raise AssertionError("request must not be sent")

        with pytest.raises(ConnectorNotFoundError):
            await _connector(handler).search("vpn", "problem")


def _oauth_strategy(handler) -> OAuthStrategy:
    return OAuthStrategy(OAUTH_CONFIG, transport=httpx.MockTransport(handler))


def _form(request: httpx.Request) -> dict[str, str]:
    return dict(httpx.QueryParams(request.content.decode()))


class TestBasicAuthStrategy:
    @pytest.mark.asyncio
    async def test_headers_are_basic_auth(self):
        strategy = BasicAuthStrategy(CONFIG)
        headers = await strategy.headers()

        assert headers["Authorization"].startswith("Basic ")
        assert headers["Accept"] == "application/json"
        strategy.invalidate()  # no-op, must not raise


class TestOAuthStrategy:
    @pytest.mark.asyncio
    async def test_token_fetched_and_cached_on_second_call(self):
        calls = {"count": 0}

        def handler(request: httpx.Request) -> httpx.Response:
            calls["count"] += 1
            assert request.url.path == "/oauth_token.do"
            form = _form(request)
            assert form["grant_type"] == "password"
            assert form["client_id"] == "cid"
            assert form["client_secret"] == "csecret"
            assert form["username"] == "svc"
            assert form["password"] == "secret"
            return _json_response(
                {"access_token": "tok1", "refresh_token": "ref1", "expires_in": 3600}
            )

        strategy = _oauth_strategy(handler)
        headers1 = await strategy.headers()
        headers2 = await strategy.headers()

        assert headers1 == {"Authorization": "Bearer tok1", "Accept": "application/json"}
        assert headers2 == headers1
        assert calls["count"] == 1  # second call reused the cached token

    @pytest.mark.asyncio
    async def test_expired_token_uses_refresh_grant(self, monkeypatch):
        grants: list[str] = []
        fake_time = {"t": 1_000.0}
        monkeypatch.setattr(auth_module, "_now", lambda: fake_time["t"])

        def handler(request: httpx.Request) -> httpx.Response:
            form = _form(request)
            grants.append(form["grant_type"])
            if form["grant_type"] == "password":
                return _json_response(
                    {"access_token": "tok1", "refresh_token": "ref1", "expires_in": 3600}
                )
            assert form["refresh_token"] == "ref1"
            return _json_response({"access_token": "tok2", "expires_in": 3600})

        strategy = _oauth_strategy(handler)
        headers1 = await strategy.headers()
        fake_time["t"] += 4000  # past expiry (3600s - 60s skew)
        headers2 = await strategy.headers()

        assert headers1["Authorization"] == "Bearer tok1"
        assert headers2["Authorization"] == "Bearer tok2"
        assert grants == ["password", "refresh_token"]

    @pytest.mark.asyncio
    async def test_refresh_failure_falls_back_to_password_grant(self, monkeypatch):
        grants: list[str] = []
        monkeypatch.setattr(auth_module, "_now", lambda: 1_000.0)

        def handler(request: httpx.Request) -> httpx.Response:
            form = _form(request)
            grants.append(form["grant_type"])
            if form["grant_type"] == "refresh_token":
                return _json_response({"error": "invalid_grant"}, status_code=400)
            return _json_response({"access_token": "tok-new", "expires_in": 3600})

        strategy = _oauth_strategy(handler)
        strategy._access_token = "stale"
        strategy._refresh_token = "ref-stale"
        strategy._expires_at = 0.0  # already expired

        headers = await strategy.headers()

        assert headers["Authorization"] == "Bearer tok-new"
        assert grants == ["refresh_token", "password"]

    @pytest.mark.asyncio
    async def test_non_2xx_token_response_raises_upstream_error_without_echoing_credentials(self):
        def handler(request: httpx.Request) -> httpx.Response:
            return _json_response({"error": "invalid_client"}, status_code=401)

        strategy = _oauth_strategy(handler)
        with pytest.raises(ConnectorUpstreamError) as exc_info:
            await strategy.headers()

        assert exc_info.value.status_code == 401
        assert "csecret" not in str(exc_info.value)
        assert "secret" not in str(exc_info.value)

    @pytest.mark.asyncio
    async def test_malformed_token_response_raises_upstream_error(self):
        def handler(request: httpx.Request) -> httpx.Response:
            return _json_response({"not_a_token": True})

        strategy = _oauth_strategy(handler)
        with pytest.raises(ConnectorUpstreamError, match="malformed"):
            await strategy.headers()

    def test_invalidate_clears_cache(self):
        strategy = OAuthStrategy(OAUTH_CONFIG)
        cached: str | None = "tok"
        strategy._access_token = cached
        strategy._expires_at = 9_999_999_999.0

        strategy.invalidate()

        assert strategy._access_token is None
        assert strategy._expires_at == 0.0

    @pytest.mark.asyncio
    async def test_token_url_checked_against_allowlist(self):
        config = ServiceNowConfig(
            instance_url="https://internal.example.org",
            username="svc",
            password="secret",
            timeout_s=5,
            max_notes=50,
            auth_method="oauth",
            client_id="cid",
            client_secret="csecret",
            allow_write=False,
            kb_base="",
        )

        def handler(request: httpx.Request) -> httpx.Response:  # pragma: no cover
            raise AssertionError("request must not be sent")

        strategy = OAuthStrategy(config, transport=httpx.MockTransport(handler))
        with pytest.raises(ConnectorSecurityError, match="allowlist"):
            await strategy.headers()


class TestServiceNowConfigOAuth:
    _REQUIRED_ENV: ClassVar[dict[str, str]] = {
        "SERVICENOW_INSTANCE_URL": "https://dev.service-now.com",
        "SERVICENOW_USERNAME": "svc",
        "SERVICENOW_PASSWORD": "secret",
    }

    def _set_env(self, monkeypatch, **overrides):
        for key, value in {**self._REQUIRED_ENV, **overrides}.items():
            monkeypatch.setenv(key, value)

    def test_defaults_to_basic_auth(self, monkeypatch):
        self._set_env(monkeypatch)
        monkeypatch.delenv("SERVICENOW_AUTH", raising=False)

        config = get_servicenow_config()

        assert config is not None
        assert config.auth_method == "basic"

    def test_oauth_requires_client_credentials(self, monkeypatch):
        self._set_env(monkeypatch, SERVICENOW_AUTH="oauth")
        monkeypatch.delenv("SERVICENOW_CLIENT_ID", raising=False)
        monkeypatch.delenv("SERVICENOW_CLIENT_SECRET", raising=False)

        assert get_servicenow_config() is None

    def test_oauth_configured_with_client_credentials(self, monkeypatch):
        self._set_env(
            monkeypatch,
            SERVICENOW_AUTH="oauth",
            SERVICENOW_CLIENT_ID="cid",
            SERVICENOW_CLIENT_SECRET="csecret",
        )

        config = get_servicenow_config()

        assert config is not None
        assert config.auth_method == "oauth"
        assert config.client_id == "cid"
        assert config.client_secret == "csecret"

    def test_allow_write_and_kb_base_default_off(self, monkeypatch):
        self._set_env(monkeypatch)
        monkeypatch.delenv("SERVICENOW_ALLOW_WRITE", raising=False)
        monkeypatch.delenv("SERVICENOW_KB_BASE", raising=False)

        config = get_servicenow_config()

        assert config is not None
        assert config.allow_write is False
        assert config.kb_base == ""

    def test_allow_write_and_kb_base_read_from_env(self, monkeypatch):
        self._set_env(monkeypatch, SERVICENOW_ALLOW_WRITE=" True ", SERVICENOW_KB_BASE="c" * 32)

        config = get_servicenow_config()

        assert config is not None
        assert config.allow_write is True
        assert config.kb_base == "c" * 32


KB_EXISTING_ROW = {
    "sys_id": SYS_ID_2,
    "number": "KB0000099",
}

KB_CREATED_ROW = {
    "sys_id": SYS_ID_2,
    "number": "KB0000100",
}


def _write_connector(handler, config: ServiceNowConfig = WRITE_CONFIG) -> ServiceNowConnector:
    return ServiceNowConnector(config=config, transport=httpx.MockTransport(handler))


class TestWriteBack:
    @pytest.mark.asyncio
    async def test_write_disabled_by_default_raises(self):
        def handler(request: httpx.Request) -> httpx.Response:  # pragma: no cover
            raise AssertionError("request must not be sent")

        connector = _write_connector(handler, config=CONFIG)  # allow_write=False
        draft = KBDraft(title="T", body_html="<p>b</p>", correlation_id="a" * 10)

        with pytest.raises(ConnectorConfigurationError, match="SERVICENOW_ALLOW_WRITE"):
            await connector.write_back(draft)

    @pytest.mark.asyncio
    async def test_invalid_correlation_id_refused_before_any_request(self):
        def handler(request: httpx.Request) -> httpx.Response:  # pragma: no cover
            raise AssertionError("request must not be sent")

        connector = _write_connector(handler)
        draft = KBDraft(title="T", body_html="<p>b</p>", correlation_id="short")

        with pytest.raises(ConnectorError) as exc_info:
            await connector.write_back(draft)
        assert not isinstance(exc_info.value, ConnectorConfigurationError)

    @pytest.mark.asyncio
    async def test_happy_path_create_without_kb_base(self):
        posts: list[dict[str, Any]] = []

        def handler(request: httpx.Request) -> httpx.Response:
            if request.method == "GET":
                assert request.url.params["sysparm_query"] == "meta=kbdojo:abcdefgh12"
                assert request.url.params["sysparm_fields"] == "sys_id,number"
                assert request.url.params["sysparm_limit"] == "1"
                return _json_response({"result": []})
            body = json.loads(request.content)
            posts.append(body)
            assert body["short_description"] == "How to reset VPN"
            assert body["text"] == "<p>Steps</p>"
            assert body["meta"] == "kbdojo:abcdefgh12"
            assert body["workflow_state"] == "draft"
            assert "kb_knowledge_base" not in body
            return _json_response({"result": KB_CREATED_ROW})

        connector = _write_connector(handler)
        draft = KBDraft(
            title="How to reset VPN", body_html="<p>Steps</p>", correlation_id="abcdefgh12"
        )

        result = await connector.write_back(draft)

        assert len(posts) == 1
        assert result.connector == "servicenow"
        assert result.created is True
        assert result.external_id == "KB0000100"
        assert result.url == "https://dev.service-now.com/kb_view.do?sysparm_article=KB0000100"

    @pytest.mark.asyncio
    async def test_happy_path_create_with_kb_base(self):
        def handler(request: httpx.Request) -> httpx.Response:
            if request.method == "GET":
                return _json_response({"result": []})
            body = json.loads(request.content)
            assert body["kb_knowledge_base"] == "c" * 32
            return _json_response({"result": KB_CREATED_ROW})

        connector = _write_connector(handler, config=WRITE_CONFIG_WITH_KB_BASE)
        draft = KBDraft(title="T", body_html="<p>b</p>", correlation_id="abcdefgh12")

        result = await connector.write_back(draft)

        assert result.created is True

    @pytest.mark.asyncio
    async def test_double_publish_same_correlation_id_is_idempotent(self):
        state = {"created": False}
        post_calls = {"count": 0}

        def handler(request: httpx.Request) -> httpx.Response:
            if request.method == "GET":
                if state["created"]:
                    return _json_response({"result": [KB_EXISTING_ROW]})
                return _json_response({"result": []})
            post_calls["count"] += 1
            state["created"] = True
            return _json_response({"result": KB_EXISTING_ROW})

        connector = _write_connector(handler)
        draft = KBDraft(title="T", body_html="<p>b</p>", correlation_id="abcdefgh12")

        first = await connector.write_back(draft)
        second = await connector.write_back(draft)

        assert post_calls["count"] == 1  # exactly one POST across both calls
        assert first.created is True
        assert second.created is False
        assert first.external_id == second.external_id == "KB0000099"

    @pytest.mark.asyncio
    async def test_upstream_500_on_create_post_is_not_retried(self):
        post_calls = {"count": 0}

        def handler(request: httpx.Request) -> httpx.Response:
            if request.method == "GET":
                return _json_response({"result": []})
            post_calls["count"] += 1
            return _json_response({}, status_code=500)

        connector = _write_connector(handler)
        draft = KBDraft(title="T", body_html="<p>b</p>", correlation_id="abcdefgh12")

        with pytest.raises(ConnectorUpstreamError) as exc_info:
            await connector.write_back(draft)

        assert exc_info.value.status_code == 500
        assert post_calls["count"] == 1  # no retry on a non-idempotent create

    @pytest.mark.asyncio
    async def test_single_401_then_success_on_post(self):
        post_calls = {"count": 0}

        def handler(request: httpx.Request) -> httpx.Response:
            if request.method == "GET":
                return _json_response({"result": []})
            post_calls["count"] += 1
            if post_calls["count"] == 1:
                return _json_response({}, status_code=401)
            return _json_response({"result": KB_CREATED_ROW})

        connector = _write_connector(handler)
        draft = KBDraft(title="T", body_html="<p>b</p>", correlation_id="abcdefgh12")

        result = await connector.write_back(draft)

        assert post_calls["count"] == 2
        assert result.created is True
        assert result.external_id == "KB0000100"

    def test_effective_capabilities_and_write_target_when_write_disabled(self):
        connector = ServiceNowConnector(config=CONFIG)  # allow_write=False

        assert connector.effective_capabilities() == ["fetch", "search"]
        assert connector.write_target() is None

    def test_effective_capabilities_and_write_target_when_write_enabled(self):
        connector = ServiceNowConnector(config=WRITE_CONFIG)

        assert connector.effective_capabilities() == ["fetch", "search", "write_kb"]
        assert connector.write_target() == "dev.service-now.com"

    def test_effective_capabilities_when_unconfigured(self):
        connector = ServiceNowConnector(config=None)

        assert connector.effective_capabilities() == ["fetch", "search"]
        assert connector.write_target() is None
