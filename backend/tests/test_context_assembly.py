"""WP-7.2 tests for server-side context assembly.

Covers the ``assemble_context`` resolver (identity fast path, ref
resolution and ordering, and every failure gate) plus the acceptance
criterion: a research job launched with ``context_refs`` must carry the
fetched document text into the agent's input string.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from typing import Any, ClassVar
from unittest.mock import MagicMock

import pytest

import app.connectors.registry as registry_module
from app.ai.errors import AgentExecutionError
from app.api.ai.research_jobs import run_standard_research_job
from app.api.common.context_assembly import assemble_context
from app.api.common.job_registry import registry
from app.connectors.base import (
    ConnectorUpstreamError,
    ContextConnector,
    ContextDocument,
)
from app.connectors.registry import register_connector, reset_connectors
from app.models.ai_models import AgentContent, ContextRef, ResearchJobStatus


class FakeConnector(ContextConnector):
    """In-memory connector standing in for a real upstream."""

    name = "fake"
    title = "Fake System"
    kinds = ("incident",)
    capabilities = frozenset({"fetch"})

    configured: ClassVar[bool] = True
    documents: ClassVar[dict[str, ContextDocument]] = {}
    fail_with: ClassVar[Exception | None] = None

    def is_configured(self) -> bool:
        return type(self).configured

    async def fetch(self, external_id: str, kind: str = "incident") -> ContextDocument:
        failure = type(self).fail_with
        if failure is not None:
            raise failure
        return type(self).documents[external_id]

    async def health_check(self) -> dict[str, Any]:
        return {"status": "ok"}


def _doc(external_id: str, title: str) -> ContextDocument:
    return ContextDocument(
        connector="fake",
        kind="incident",
        external_id=external_id,
        title=title,
        fields={"state": "New"},
    )


@pytest.fixture
def fake_connector(monkeypatch):
    """Register the fake connector with a clean env and reset state."""
    monkeypatch.delenv("CONNECTORS_ENABLED", raising=False)
    register_connector(FakeConnector)
    FakeConnector.configured = True
    FakeConnector.documents = {
        "INC1": _doc("INC1", "Printer on fire"),
        "INC2": _doc("INC2", "Server down"),
    }
    FakeConnector.fail_with = None
    reset_connectors()
    yield FakeConnector
    registry_module._classes.pop("fake", None)
    reset_connectors()


class TestIdentityFastPath:
    @pytest.mark.asyncio
    async def test_none_stays_none_without_refs(self, fake_connector):
        assert await assemble_context(None, None) is None

    @pytest.mark.asyncio
    async def test_plain_text_unchanged_without_refs(self, fake_connector):
        assert await assemble_context("hello world", None) == "hello world"

    @pytest.mark.asyncio
    async def test_empty_ref_list_is_identity(self, fake_connector):
        assert await assemble_context("keep me", []) == "keep me"


class TestRefResolution:
    @pytest.mark.asyncio
    async def test_ref_appended_after_client_text(self, fake_connector):
        result = await assemble_context(
            "client context", [ContextRef(connector="fake", external_id="INC1")]
        )
        assert result is not None
        assert result.startswith("client context\n\n")
        assert "BEGIN EXTERNAL CONTEXT" in result
        assert "Printer on fire" in result

    @pytest.mark.asyncio
    async def test_ref_without_client_text(self, fake_connector):
        result = await assemble_context(None, [ContextRef(connector="fake", external_id="INC1")])
        assert result is not None
        assert result.startswith("=== BEGIN EXTERNAL CONTEXT")
        assert "Printer on fire" in result

    @pytest.mark.asyncio
    async def test_multiple_refs_preserve_order(self, fake_connector):
        result = await assemble_context(
            None,
            [
                ContextRef(connector="fake", external_id="INC1"),
                ContextRef(connector="fake", external_id="INC2"),
            ],
        )
        assert result is not None
        assert result.index("Printer on fire") < result.index("Server down")


class TestFailureGates:
    @pytest.mark.asyncio
    async def test_unknown_connector_raises(self, fake_connector):
        with pytest.raises(AgentExecutionError) as exc:
            await assemble_context(None, [ContextRef(connector="nope", external_id="INC1")])
        assert "not available" in exc.value.message

    @pytest.mark.asyncio
    async def test_unconfigured_connector_raises(self, fake_connector):
        FakeConnector.configured = False
        with pytest.raises(AgentExecutionError) as exc:
            await assemble_context(None, [ContextRef(connector="fake", external_id="INC1")])
        assert "not available" in exc.value.message

    @pytest.mark.asyncio
    async def test_fetch_failure_raises(self, fake_connector):
        FakeConnector.fail_with = ConnectorUpstreamError("HTTP 500", status_code=500)
        with pytest.raises(AgentExecutionError) as exc:
            await assemble_context(None, [ContextRef(connector="fake", external_id="INC1")])
        assert "fake" in exc.value.message
        assert "INC1" in exc.value.message

    @pytest.mark.asyncio
    async def test_disabled_gate_raises(self, fake_connector, monkeypatch):
        monkeypatch.setenv("CONNECTORS_ENABLED", "false")
        with pytest.raises(AgentExecutionError) as exc:
            await assemble_context(None, [ContextRef(connector="fake", external_id="INC1")])
        assert "disabled" in exc.value.message


class TestResearchJobAcceptance:
    """A research job launched with context_refs must feed the fetched
    document text into the agent input (via injected fake connector)."""

    @pytest.mark.asyncio
    async def test_fetched_context_reaches_agent_input(self, fake_connector):
        captured: dict[str, str] = {}

        async def run_agent(agent_name, input_text, max_turns=None):
            captured["input"] = input_text
            return AgentContent(content="<p>done</p>\nSOURCES:\n"), None

        service = MagicMock()
        service.get_service_name.return_value = "FakeProvider"
        service.run_agent = run_agent

        job_id = "research_ctx_accept"
        registry.create(job_id, kind="research", status=ResearchJobStatus.QUEUED)
        try:
            await run_standard_research_job(
                job_id,
                "why is the printer broken",
                service,
                context_text="client note",
                context_refs=[ContextRef(connector="fake", external_id="INC1")],
            )

            record = registry.get(job_id)
            assert record is not None
            assert record["status"] == ResearchJobStatus.COMPLETED
            assert "input" in captured
            # Both the client text and the fetched document reached the agent.
            assert "client note" in captured["input"]
            assert "Printer on fire" in captured["input"]
            assert "BEGIN EXTERNAL CONTEXT" in captured["input"]
        finally:
            registry.store.delete(job_id)
