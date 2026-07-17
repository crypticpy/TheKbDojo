"""WP-1.8 acceptance tests: Bing grounding is never fabricated.

When the Bing key is unset or search fails, agents must receive an honest
"search unavailable" tool output, produce zero sources, and flag the result
with ``metadata.grounding = "unavailable"`` — no placeholder URLs anywhere.
"""

import sys
from pathlib import Path

# Add the backend directory to the Python path
sys.path.insert(0, str(Path(__file__).parent.parent))

import json
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.ai_azure.context import AzureAIContext


def _bing_function_call() -> MagicMock:
    call = MagicMock()
    call.type = "function_call"
    call.name = "bing_search"
    call.arguments = json.dumps({"query": "azure updates", "count": 3})
    call.call_id = "call_1"
    return call


def _reset_bing(monkeypatch) -> None:
    """Force the Bing tool singleton to rebuild without an API key."""
    from app.ai_azure.tools import bing_search

    monkeypatch.delenv("AZURE_BING_SEARCH_KEY", raising=False)
    monkeypatch.setattr(bing_search, "_bing_tool", None)


class TestBingSearchTool:
    def test_unconfigured_tool_reports_unavailable(self, monkeypatch):
        from app.ai_azure.tools.bing_search import BingSearchTool

        monkeypatch.delenv("AZURE_BING_SEARCH_KEY", raising=False)

        assert BingSearchTool(api_key=None).is_configured is False
        assert BingSearchTool(api_key="real-key").is_configured is True

    @pytest.mark.asyncio
    async def test_unconfigured_search_returns_empty(self, monkeypatch):
        from app.ai_azure.tools.bing_search import BingSearchTool

        monkeypatch.delenv("AZURE_BING_SEARCH_KEY", raising=False)
        tool = BingSearchTool(api_key=None)

        assert await tool.search("azure updates") == []
        assert await tool.search_news("azure updates") == []


class TestHandleToolCalls:
    @pytest.mark.asyncio
    async def test_unconfigured_bing_yields_no_sources(self, monkeypatch):
        from app.ai_azure import engine

        _reset_bing(monkeypatch)

        final_response = MagicMock()
        client = MagicMock()
        client.responses.create = AsyncMock(return_value=final_response)
        response = MagicMock()
        response.id = "resp_1"

        result, sources, grounding_available = await engine._handle_tool_calls(
            client, "gpt-4o-deploy", response, [_bing_function_call()], AzureAIContext()
        )

        assert result is final_response
        assert sources == []
        assert grounding_available is False

        # The model is told the truth instead of receiving placeholder results.
        tool_outputs = client.responses.create.call_args.kwargs["input"]
        payload = json.loads(tool_outputs[0]["output"])
        assert payload["results"] == []
        assert payload["status"] == "search_unavailable"
        assert "bing.com/search?q=" not in json.dumps(payload)


class TestRunAzureAgent:
    @pytest.mark.asyncio
    async def test_flags_unavailable_grounding_in_metadata(self, monkeypatch):
        from app.ai_azure import engine

        _reset_bing(monkeypatch)

        first_response = MagicMock()
        first_response.output = [_bing_function_call()]
        first_response.id = "resp_1"
        first_response.usage = None
        first_response.output_text = ""

        final_response = MagicMock()
        final_response.output = []
        final_response.output_text = "Answer based on model knowledge; sources unverified."
        final_response.usage = None

        client = MagicMock()
        client.responses.create = AsyncMock(side_effect=[first_response, final_response])

        monkeypatch.setattr(engine, "get_azure_config", MagicMock(return_value=MagicMock()))
        monkeypatch.setattr(engine, "get_azure_responses_client", MagicMock(return_value=client))
        monkeypatch.setattr(engine, "_get_agent_deployment", MagicMock(return_value="gpt-4o-dep"))

        output, sources = await engine.run_azure_agent("standard_research", "What changed?")

        assert sources is None
        assert output.metadata is not None
        assert output.metadata["grounding"] == "unavailable"
        assert "bing.com/search?q=" not in output.content
