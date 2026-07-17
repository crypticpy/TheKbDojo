"""WP-7.1 endpoint tests: /api/connectors registry surface and fetch flow."""

import sys
from pathlib import Path

# Add the backend directory to the Python path
sys.path.insert(0, str(Path(__file__).parent.parent))

from typing import Any, ClassVar

import pytest
from fastapi.testclient import TestClient

import app.connectors.registry as registry_module
from app.connectors.base import (
    ConnectorNotFoundError,
    ConnectorUpstreamError,
    ContextConnector,
    ContextDocument,
    ContextNote,
    KBDraft,
    SearchHit,
    SearchPage,
    WriteResult,
)
from app.connectors.registry import register_connector, reset_connectors
from app.main import app


class FakeConnector(ContextConnector):
    """In-memory connector standing in for a real upstream."""

    name = "fake"
    title = "Fake System"
    kinds = ("incident",)
    capabilities = frozenset({"fetch", "search", "write_kb"})

    configured: ClassVar[bool] = True
    documents: ClassVar[dict[str, ContextDocument]] = {}
    fail_with: ClassVar[Exception | None] = None
    search_results: ClassVar[dict[str, SearchPage]] = {}
    search_fail_with: ClassVar[Exception | None] = None
    write_enabled: ClassVar[bool] = False
    write_target_host: ClassVar[str | None] = None
    write_result: ClassVar[WriteResult | None] = None
    write_fail_with: ClassVar[Exception | None] = None

    def is_configured(self) -> bool:
        return type(self).configured

    async def fetch(self, external_id: str, kind: str = "incident") -> ContextDocument:
        failure = type(self).fail_with
        if failure is not None:
            raise failure
        try:
            return type(self).documents[external_id]
        except KeyError:
            raise ConnectorNotFoundError(f"'{external_id}' not found.") from None

    async def search(
        self, query: str, kind: str, limit: int = 10, cursor: str | None = None
    ) -> SearchPage:
        failure = type(self).search_fail_with
        if failure is not None:
            raise failure
        return type(self).search_results.get(query, SearchPage(items=[], total=0, next_cursor=None))

    async def health_check(self) -> dict[str, Any]:
        return {"status": "ok"}

    def effective_capabilities(self) -> list[str]:
        caps = set(self.capabilities)
        if not type(self).write_enabled:
            caps.discard("write_kb")
        return sorted(caps)

    def write_target(self) -> str | None:
        return type(self).write_target_host

    async def write_back(self, draft: KBDraft) -> WriteResult:
        failure = type(self).write_fail_with
        if failure is not None:
            raise failure
        result = type(self).write_result
        if result is not None:
            return result
        return WriteResult(connector="fake", created=True, external_id="KB1", url=None)


DOC = ContextDocument(
    connector="fake",
    kind="incident",
    external_id="INC1",
    title="Printer on fire",
    fields={"state": "New"},
    notes=[ContextNote(author="sam", timestamp="2026-07-01", kind="comment", text="Smoke seen.")],
)


@pytest.fixture
def client(monkeypatch):
    """TestClient with the fake connector registered and clean env/state."""
    monkeypatch.delenv("CONNECTORS_ENABLED", raising=False)
    for var in ("SERVICENOW_INSTANCE_URL", "SERVICENOW_USERNAME", "SERVICENOW_PASSWORD"):
        monkeypatch.delenv(var, raising=False)
    register_connector(FakeConnector)
    FakeConnector.configured = True
    FakeConnector.documents = {"INC1": DOC}
    FakeConnector.fail_with = None
    FakeConnector.search_results = {}
    FakeConnector.search_fail_with = None
    FakeConnector.write_enabled = False
    FakeConnector.write_target_host = None
    FakeConnector.write_result = None
    FakeConnector.write_fail_with = None
    reset_connectors()
    yield TestClient(app)
    registry_module._classes.pop("fake", None)
    reset_connectors()


class TestListConnectors:
    def test_lists_registered_connectors_with_configured_state(self, client):
        response = client.get("/api/connectors")

        assert response.status_code == 200
        by_name = {c["name"]: c for c in response.json()}
        assert by_name["fake"]["configured"] is True
        assert by_name["fake"]["capabilities"] == ["fetch", "search"]
        assert by_name["fake"]["write_target"] is None
        # ServiceNow registers on import; without SERVICENOW_* env it is unconfigured.
        assert by_name["servicenow"]["configured"] is False
        assert by_name["servicenow"]["kinds"] == ["incident", "kb_article"]

    def test_disabled_gate_returns_empty_list(self, client, monkeypatch):
        monkeypatch.setenv("CONNECTORS_ENABLED", "false")
        assert client.get("/api/connectors").json() == []

    def test_write_capability_and_target_reflected_when_enabled(self, client):
        FakeConnector.write_enabled = True
        FakeConnector.write_target_host = "fake.example.com"

        response = client.get("/api/connectors")

        by_name = {c["name"]: c for c in response.json()}
        assert by_name["fake"]["capabilities"] == ["fetch", "search", "write_kb"]
        assert by_name["fake"]["write_target"] == "fake.example.com"


class TestFetchEndpoint:
    def test_fetch_returns_document_and_context_text(self, client):
        response = client.post(
            "/api/connectors/fake/fetch", json={"external_id": "INC1", "kind": "incident"}
        )

        assert response.status_code == 200
        body = response.json()
        assert body["document"]["title"] == "Printer on fire"
        assert body["document"]["notes"][0]["author"] == "sam"
        assert "BEGIN EXTERNAL CONTEXT" in body["context_text"]
        assert "Smoke seen." in body["context_text"]

    def test_unknown_connector_404(self, client):
        response = client.post("/api/connectors/nope/fetch", json={"external_id": "INC1"})
        assert response.status_code == 404
        assert "nope" in response.json()["detail"]

    def test_unconfigured_connector_503(self, client):
        FakeConnector.configured = False
        response = client.post("/api/connectors/fake/fetch", json={"external_id": "INC1"})
        assert response.status_code == 503
        assert "not configured" in response.json()["detail"]

    def test_disabled_gate_503(self, client, monkeypatch):
        monkeypatch.setenv("CONNECTORS_ENABLED", "false")
        response = client.post("/api/connectors/fake/fetch", json={"external_id": "INC1"})
        assert response.status_code == 503
        assert "disabled" in response.json()["detail"]

    def test_missing_record_404(self, client):
        response = client.post("/api/connectors/fake/fetch", json={"external_id": "INC404"})
        assert response.status_code == 404

    def test_upstream_error_maps_to_502(self, client):
        FakeConnector.fail_with = ConnectorUpstreamError("HTTP 500", status_code=500)
        response = client.post("/api/connectors/fake/fetch", json={"external_id": "INC1"})
        assert response.status_code == 502
        assert "Upstream fetch failed" in response.json()["detail"]

    def test_empty_external_id_422(self, client):
        response = client.post("/api/connectors/fake/fetch", json={"external_id": ""})
        assert response.status_code == 422


class TestSearchEndpoint:
    def test_search_happy_path(self, client):
        FakeConnector.search_results = {
            "printer": SearchPage(
                items=[
                    SearchHit(
                        connector="fake",
                        kind="incident",
                        external_id="INC1",
                        title="Printer on fire",
                        snippet="New · High",
                    )
                ],
                total=1,
                next_cursor=None,
            )
        }

        response = client.post(
            "/api/connectors/fake/search", json={"query": "printer", "kind": "incident"}
        )

        assert response.status_code == 200
        body = response.json()
        assert body["items"][0]["external_id"] == "INC1"
        assert body["total"] == 1
        assert body["next_cursor"] is None

    def test_unknown_connector_404(self, client):
        response = client.post("/api/connectors/nope/search", json={"query": "printer"})
        assert response.status_code == 404
        assert "nope" in response.json()["detail"]

    def test_unconfigured_connector_503(self, client):
        FakeConnector.configured = False
        response = client.post("/api/connectors/fake/search", json={"query": "printer"})
        assert response.status_code == 503
        assert "not configured" in response.json()["detail"]

    def test_disabled_gate_503(self, client, monkeypatch):
        monkeypatch.setenv("CONNECTORS_ENABLED", "false")
        response = client.post("/api/connectors/fake/search", json={"query": "printer"})
        assert response.status_code == 503
        assert "disabled" in response.json()["detail"]

    def test_invalid_cursor_404(self, client):
        FakeConnector.search_fail_with = ConnectorNotFoundError("Invalid search cursor.")
        response = client.post(
            "/api/connectors/fake/search", json={"query": "printer", "cursor": "bad"}
        )
        assert response.status_code == 404

    def test_upstream_error_maps_to_502(self, client):
        FakeConnector.search_fail_with = ConnectorUpstreamError("HTTP 500", status_code=500)
        response = client.post("/api/connectors/fake/search", json={"query": "printer"})
        assert response.status_code == 502
        assert "Upstream search failed" in response.json()["detail"]

    def test_empty_query_422(self, client):
        response = client.post("/api/connectors/fake/search", json={"query": ""})
        assert response.status_code == 422

    def test_limit_out_of_range_422(self, client):
        response = client.post(
            "/api/connectors/fake/search", json={"query": "printer", "limit": 500}
        )
        assert response.status_code == 422

    def test_no_results_returns_empty_page(self, client):
        response = client.post("/api/connectors/fake/search", json={"query": "nothing-matches"})
        assert response.status_code == 200
        assert response.json()["items"] == []


class TestWriteEndpoint:
    def test_write_happy_path(self, client):
        FakeConnector.write_enabled = True
        FakeConnector.write_result = WriteResult(
            connector="fake", created=True, external_id="KB1", url="https://fake.example.com/kb1"
        )

        response = client.post(
            "/api/connectors/fake/write",
            json={
                "title": "How to fix it",
                "body_html": "<p>Steps</p>",
                "correlation_id": "abcdefgh12",
            },
        )

        assert response.status_code == 200
        body = response.json()
        assert body["created"] is True
        assert body["external_id"] == "KB1"
        assert body["url"] == "https://fake.example.com/kb1"

    def test_403_when_capability_absent(self, client):
        FakeConnector.write_enabled = False

        response = client.post(
            "/api/connectors/fake/write",
            json={"title": "T", "body_html": "<p>b</p>", "correlation_id": "abcdefgh12"},
        )

        assert response.status_code == 403
        assert "fake" in response.json()["detail"]

    def test_unknown_connector_404(self, client):
        response = client.post(
            "/api/connectors/nope/write",
            json={"title": "T", "body_html": "<p>b</p>", "correlation_id": "abcdefgh12"},
        )

        assert response.status_code == 404
        assert "nope" in response.json()["detail"]

    def test_bad_correlation_id_422(self, client):
        FakeConnector.write_enabled = True

        response = client.post(
            "/api/connectors/fake/write",
            json={"title": "T", "body_html": "<p>b</p>", "correlation_id": "bad"},
        )

        assert response.status_code == 422

    def test_upstream_error_maps_to_502(self, client):
        FakeConnector.write_enabled = True
        FakeConnector.write_fail_with = ConnectorUpstreamError("HTTP 500", status_code=500)

        response = client.post(
            "/api/connectors/fake/write",
            json={"title": "T", "body_html": "<p>b</p>", "correlation_id": "abcdefgh12"},
        )

        assert response.status_code == 502
        assert "Upstream write failed" in response.json()["detail"]


class TestHealthEndpoint:
    def test_health_reports_connector_status(self, client):
        response = client.get("/api/connectors/fake/health")
        assert response.status_code == 200
        assert response.json() == {"connector": "fake", "status": "ok"}
