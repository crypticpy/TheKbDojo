"""Stage-1 acceptance tests for typed agent failures (WP-1.1 / WP-1.2 / WP-1.3).

An injected provider failure must surface as HTTP 502 on synchronous
endpoints and as a FAILED job carrying the user-safe message on async
jobs — in both routing modes. The content-tool helper and the client
accessors get the same treatment at unit level.
"""

import sys
from pathlib import Path

# Add the backend directory to the Python path
sys.path.insert(0, str(Path(__file__).parent.parent))

import logging
import time
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.ai.errors import AgentExecutionError, log_agent_failure
from app.models.ai_models import ResearchJobStatus


def _make_error(message: str = "The AI provider failed.") -> AgentExecutionError:
    return AgentExecutionError(message, provider="openai", agent_name="TestAgent", detail="boom")


def _failing_service(error: AgentExecutionError) -> MagicMock:
    """Build a fake AIServiceBase whose research always raises ``error``."""
    service = MagicMock()
    service.get_service_name.return_value = "FakeProvider"
    service.is_configured.return_value = True
    service.research_topic = AsyncMock(side_effect=error)
    return service


class TestAgentExecutionError:
    """WP-1.1: the error type carries structured provider context."""

    def test_carries_context_and_payload(self):
        error = _make_error("It broke.")

        assert str(error) == "It broke."
        assert error.provider == "openai"
        assert error.agent_name == "TestAgent"
        assert error.detail == "boom"
        assert error.to_payload() == {
            "error_class": "AgentExecutionError",
            "message": "It broke.",
        }

    def test_log_agent_failure_emits_stable_line(self, caplog):
        logger = logging.getLogger("test.agent_failure")

        with caplog.at_level(logging.ERROR, logger="test.agent_failure"):
            log_agent_failure(logger, _make_error(), job_id="job-123")

        assert (
            "agent_failure job_id=job-123 provider=openai agent=TestAgent "
            "error_class=AgentExecutionError detail=boom"
        ) in caplog.text


class TestSyncEndpoints502:
    """WP-1.1: sync endpoints map AgentExecutionError to HTTP 502."""

    def test_openai_mode_research_returns_502(self, app_in_mode):
        from app.services import get_ai_service_dependency

        app = app_in_mode(use_azure=False)
        service = _failing_service(_make_error("The research agent is unavailable."))
        app.dependency_overrides[get_ai_service_dependency] = lambda: service

        client = TestClient(app)
        response = client.post(
            "/api/ai/research", json={"query": "test", "research_type": "standard"}
        )

        assert response.status_code == 502
        assert response.json()["detail"] == "The research agent is unavailable."

    def test_smart_router_research_returns_502(self, app_in_mode):
        from app.services import get_ai_service_dependency

        app = app_in_mode(use_azure=True)
        service = _failing_service(_make_error("The provider rejected the request."))
        app.dependency_overrides[get_ai_service_dependency] = lambda: service

        client = TestClient(app)
        response = client.post("/api/ai/research", json={"query": "test"})

        assert response.status_code == 502
        assert response.json()["detail"] == "The provider rejected the request."


class TestAsyncJobsFail:
    """WP-1.1: async jobs end FAILED with the user-safe message."""

    @pytest.mark.asyncio
    async def test_deep_research_job_fails(self):
        from app.api.ai.research_jobs import run_deep_research_job
        from app.api.common.models import research_jobs

        job_id = "research_test_typed_failure"
        research_jobs[job_id] = {
            "query": "test query",
            "status": ResearchJobStatus.QUEUED,
            "progress": "Job created",
            "created_at": time.time(),
            "updated_at": time.time(),
            "result": None,
            "error": None,
        }
        error = _make_error("The search agent is unavailable.")
        service = _failing_service(error)
        service.run_agent = AsyncMock(side_effect=error)

        try:
            # Planner failure falls back to the original query; every search
            # worker then fails, which must end the job FAILED — not COMPLETED
            # with error prose as content.
            await run_deep_research_job(job_id=job_id, query="test query", ai_service=service)

            job = research_jobs[job_id]
            assert job["status"] == ResearchJobStatus.FAILED
            assert "Could not retrieve results" in job["error"]
        finally:
            research_jobs.pop(job_id, None)

    def test_smart_router_async_research_job_fails(self, app_in_mode):
        from app.services import get_ai_service_dependency

        app = app_in_mode(use_azure=True)
        service = _failing_service(_make_error("The provider rejected the request."))
        app.dependency_overrides[get_ai_service_dependency] = lambda: service

        with TestClient(app) as client:
            job_id = client.post("/api/ai/research/async", json={"query": "test"}).json()["job_id"]

            deadline = time.time() + 5.0
            payload = {}
            while time.time() < deadline:
                payload = client.get(f"/api/ai/research/status/{job_id}").json()
                if payload["status"] in ("failed", "completed"):
                    break
                time.sleep(0.05)

        assert payload["status"] == "failed"
        assert payload["error"] == "The provider rejected the request."


class TestAzureEngineFailure:
    """WP-1.1: the Azure engine raises the same typed error."""

    @pytest.mark.asyncio
    async def test_run_azure_agent_raises_typed_error(self, monkeypatch):
        from app.ai_azure import engine

        client = MagicMock()
        client.responses.create = AsyncMock(
            side_effect=RuntimeError("DeploymentNotFound: no such deployment")
        )
        monkeypatch.setattr(engine, "get_azure_config", MagicMock(return_value=MagicMock()))
        monkeypatch.setattr(engine, "get_azure_responses_client", MagicMock(return_value=client))
        monkeypatch.setattr(engine, "_get_agent_deployment", MagicMock(return_value="gpt-4o-dep"))

        with pytest.raises(AgentExecutionError) as exc_info:
            await engine.run_azure_agent("synthesizer", "input")

        error = exc_info.value
        assert error.provider == "azure"
        assert error.agent_name == "synthesizer"
        assert "Azure deployment not found" in error.message
        assert "DeploymentNotFound" in error.detail


class TestContentToolHelper:
    """WP-1.3: the shared content-tool helper uses the async client."""

    @pytest.mark.asyncio
    async def test_returns_output_text(self):
        from app.ai.tools.content_tools import _call_openai_responses

        response = MagicMock()
        response.output_text = "Generated content"
        client = MagicMock()
        client.responses.create = AsyncMock(return_value=response)

        with patch("app.ai.tools.content_tools.get_openai_client", return_value=client):
            result = await _call_openai_responses("prompt text", "system message")

        assert result == "Generated content"
        kwargs = client.responses.create.call_args.kwargs
        assert kwargs["model"] == "gpt-4o"
        assert kwargs["instructions"] == "system message"
        assert kwargs["input"] == "prompt text"

    @pytest.mark.asyncio
    async def test_raises_typed_error_when_call_fails(self):
        from app.ai.tools.content_tools import _call_openai_responses

        client = MagicMock()
        client.responses.create = AsyncMock(side_effect=RuntimeError("connection reset"))

        with patch("app.ai.tools.content_tools.get_openai_client", return_value=client):
            with pytest.raises(AgentExecutionError) as exc_info:
                await _call_openai_responses("prompt text", "system message")

        error = exc_info.value
        assert error.provider == "openai"
        assert error.agent_name == "content_tool"
        assert "connection reset" in error.detail

    @pytest.mark.asyncio
    async def test_raises_typed_error_on_empty_output(self):
        from app.ai.tools.content_tools import _call_openai_responses

        response = MagicMock()
        response.output_text = ""
        client = MagicMock()
        client.responses.create = AsyncMock(return_value=response)

        with patch("app.ai.tools.content_tools.get_openai_client", return_value=client):
            with pytest.raises(AgentExecutionError):
                await _call_openai_responses("prompt text", "system message")


class TestClientAccessors:
    """WP-1.2/1.3: sync and async clients are constructed together."""

    def test_clients_share_construction_state(self):
        from app.api.common import client as client_mod

        assert (client_mod.OPENAI_CLIENT is None) == (client_mod.ASYNC_OPENAI_CLIENT is None)

    def test_async_accessor_raises_503_when_unconfigured(self):
        from app.api.common import client as client_mod

        with patch.object(client_mod, "ASYNC_OPENAI_CLIENT", None):
            with pytest.raises(HTTPException) as exc_info:
                client_mod.get_async_openai_client()

        assert exc_info.value.status_code == 503
        assert "OpenAI client is not available" in exc_info.value.detail
