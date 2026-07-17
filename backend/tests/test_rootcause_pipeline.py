"""WP-5.2 acceptance tests for the provider-agnostic root-cause pipeline.

The deep pipeline (breakdown → parallel cause searches → synthesis) must
run entirely through ``AIServiceBase.run_agent``, degrade gracefully when
the breakdown stage fails, and end FAILED when every search fails.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

import json
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

import app.main  # noqa: F401  (import order: builds the app before submodule imports)
from app.ai.errors import AgentExecutionError
from app.api.ai.rootcause_jobs import run_rootcause_job
from app.api.common.job_registry import registry
from app.models.ai_models import AgentContent, ResearchJobStatus, RootCauseAnalysisRequest

BREAKDOWN_JSON = json.dumps(
    {
        "key_components": ["database", "network"],
        "search_queries": ["postgres timeout on switchover", "tcp retransmission vpc"],
    }
)

SEARCH_HTML = (
    "<h3>Fix</h3><p>Increase the timeout.</p>\n"
    "SOURCES:\n- [Postgres docs](https://example.com/pg)\n"
)

SYNTHESIS_JSON = json.dumps(
    {
        "analysis_summary": "<h2>Problem Analysis</h2><p>Replication lag.</p>",
        "possible_causes": ["Replication timeout", "Network latency"],
        "solution_steps": "<h3>Solution Steps</h3><ol><li>Raise timeout</li></ol>",
        "sources": [{"title": "Postgres docs", "url": "https://example.com/pg"}],
    }
)


def _request() -> RootCauseAnalysisRequest:
    return RootCauseAnalysisRequest(
        issue_description="Replication fails after switchover",
        editor_content="<p>KB draft</p>",
        context_text="Ubuntu 22.04",
        analysis_type="deep",
    )


def _service(run_agent) -> MagicMock:
    service = MagicMock()
    service.get_service_name.return_value = "FakeProvider"
    service.is_configured.return_value = True
    service.run_agent = run_agent
    return service


def _no_sleep():
    """Silence the UI-pacing sleeps so tests stay fast."""
    return patch("asyncio.sleep", AsyncMock())


@pytest.mark.asyncio
async def test_deep_pipeline_completes_with_structured_result():
    async def run_agent(agent_name, input_text, max_turns=None):
        if agent_name == "issue_breakdown":
            return AgentContent(content=BREAKDOWN_JSON), None
        assert agent_name == "root_cause"
        if input_text.startswith("You are analyzing this technical issue"):
            return AgentContent(content=SYNTHESIS_JSON), None
        return AgentContent(content=SEARCH_HTML), None

    job_id = "rootcause_test_happy"
    registry.create(job_id, kind="rootcause")
    try:
        with _no_sleep():
            await run_rootcause_job(job_id, _request(), _service(run_agent))

        record = registry.get(job_id)
        assert record is not None
        assert record["status"] == ResearchJobStatus.COMPLETED

        result = record["result"]
        assert result["analysis_summary"]["content"].startswith("<h2>Problem Analysis</h2>")
        assert result["possible_causes"] == ["Replication timeout", "Network latency"]
        assert "Solution Steps" in result["solution_steps"]["content"]
        # Sources are deduplicated by URL across synthesis + search phases.
        urls = [s["url"] for s in result["sources"]]
        assert urls.count("https://example.com/pg") == 1

        # Both searches recorded an in_progress and a completed entry.
        updates = record["query_updates"]
        statuses = [(u["index"], u["status"]) for u in updates]
        assert (0, "in_progress") in statuses and (0, "completed") in statuses
        assert (1, "in_progress") in statuses and (1, "completed") in statuses
    finally:
        registry.store.delete(job_id)


@pytest.mark.asyncio
async def test_breakdown_failure_degrades_to_original_query():
    calls = []

    async def run_agent(agent_name, input_text, max_turns=None):
        calls.append(agent_name)
        if agent_name == "issue_breakdown":
            raise AgentExecutionError(
                "Breakdown agent unavailable.",
                provider="fake",
                agent_name="issue_breakdown",
                detail="boom",
            )
        if input_text.startswith("You are analyzing this technical issue"):
            return AgentContent(content=SYNTHESIS_JSON), None
        # The single fallback search carries the raw issue description.
        assert "Replication fails after switchover" in input_text
        return AgentContent(content=SEARCH_HTML), None

    job_id = "rootcause_test_degraded"
    registry.create(job_id, kind="rootcause")
    try:
        with _no_sleep():
            await run_rootcause_job(job_id, _request(), _service(run_agent))

        record = registry.get(job_id)
        assert record is not None
        assert record["status"] == ResearchJobStatus.COMPLETED
        # breakdown + exactly one fallback search + synthesis
        assert calls.count("root_cause") == 2
    finally:
        registry.store.delete(job_id)


@pytest.mark.asyncio
async def test_all_searches_failing_ends_job_failed():
    async def run_agent(agent_name, input_text, max_turns=None):
        if agent_name == "issue_breakdown":
            return AgentContent(content=BREAKDOWN_JSON), None
        raise AgentExecutionError(
            "Search agent unavailable.",
            provider="fake",
            agent_name="root_cause",
            detail="boom",
        )

    job_id = "rootcause_test_all_fail"
    registry.create(job_id, kind="rootcause")
    try:
        with _no_sleep():
            await run_rootcause_job(job_id, _request(), _service(run_agent))

        record = registry.get(job_id)
        assert record is not None
        assert record["status"] == ResearchJobStatus.FAILED
        assert "Could not retrieve results" in record["error"]
    finally:
        registry.store.delete(job_id)
