# backend/tests/test_agent_timeouts.py
"""Tests for agent execution ceilings (WP-2.3).

A stalled provider call must surface as a typed timeout: sync endpoints
return HTTP 504, async jobs end FAILED with a user-safe message.
"""

import asyncio
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.ai.errors import AgentExecutionError, AgentTimeoutError
from app.api.common.job_registry import InMemoryJobStore, JobRegistry, spawn_job
from app.models.ai_models import ResearchJobStatus


async def _stall(*args, **kwargs):
    await asyncio.sleep(30)


class TestOpenAIEngineTimeout:
    @pytest.mark.asyncio
    async def test_stalled_run_raises_typed_timeout(self, monkeypatch):
        from app.ai import engine

        monkeypatch.setattr(engine, "AGENT_RUN_TIMEOUT_S", 0.05)
        runner = MagicMock()
        runner.run = _stall
        monkeypatch.setattr(engine, "Runner", runner)

        agent = MagicMock()
        agent.name = "test_agent"

        with pytest.raises(AgentTimeoutError) as exc_info:
            await engine.run_agent_task(agent, "input")

        error = exc_info.value
        assert error.provider == "openai"
        assert error.agent_name == "test_agent"
        assert error.http_status == 504
        assert "timed out" in error.message
        assert isinstance(error, AgentExecutionError)  # existing catch sites cover it


class TestAzureEngineTimeout:
    @pytest.mark.asyncio
    async def test_stalled_run_raises_typed_timeout(self, monkeypatch):
        from app.ai_azure import engine

        monkeypatch.setattr(engine, "AGENT_RUN_TIMEOUT_S", 0.05)
        client = MagicMock()
        client.responses.create = _stall
        monkeypatch.setattr(engine, "get_azure_config", MagicMock(return_value=MagicMock()))
        monkeypatch.setattr(engine, "get_azure_responses_client", MagicMock(return_value=client))
        monkeypatch.setattr(engine, "_get_agent_deployment", MagicMock(return_value="gpt-4o-dep"))

        with pytest.raises(AgentTimeoutError) as exc_info:
            await engine.run_azure_agent("synthesizer", "input")

        error = exc_info.value
        assert error.provider == "azure"
        assert error.http_status == 504
        assert "timed out" in error.message


class TestSyncEndpointReturns504:
    def test_research_endpoint_maps_timeout_to_504(self, app_in_mode):
        from unittest.mock import MagicMock

        from fastapi.testclient import TestClient

        from app.services import get_ai_service_dependency

        app = app_in_mode(use_azure=False)
        error = AgentTimeoutError(
            "The AI agent timed out after 300 seconds.",
            provider="openai",
            agent_name="KBDojoAgent",
        )
        service = MagicMock()
        service.get_service_name.return_value = "FakeProvider"
        service.research_topic = AsyncMock(side_effect=error)
        app.dependency_overrides[get_ai_service_dependency] = lambda: service

        client = TestClient(app)
        response = client.post("/api/ai/research", json={"query": "q", "research_type": "standard"})

        assert response.status_code == 504
        assert "timed out" in response.json()["detail"]


class TestAsyncJobTimeout:
    @pytest.mark.asyncio
    async def test_timed_out_job_ends_failed(self):
        reg = JobRegistry(InMemoryJobStore(), success_ttl_s=3600, failure_ttl_s=3600)
        reg.create("job-t", "research", status=ResearchJobStatus.SEARCHING)

        async def stalled_provider_job():
            raise AgentTimeoutError(
                "The AI agent timed out after 300 seconds.",
                provider="openai",
                agent_name="KBDojoAgent",
            )

        await spawn_job("job-t", stalled_provider_job(), job_registry=reg)

        record = reg.get("job-t")
        assert record is not None
        assert record["status"] == ResearchJobStatus.FAILED
        assert "timed out" in record["error"]
