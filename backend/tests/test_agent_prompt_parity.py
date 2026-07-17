"""WP-3.3: both providers must resolve agents from the shared catalog.

Acceptance (PILOT_READINESS_PLAN §WP-3.3): for every agent in the shared
catalog, the OpenAI registry agent and the Azure engine resolve identical
instruction text — differing only in the provider's grounding-tool wording —
and the Azure deployment mapping is driven by the shared AGENT_MODEL_MAP.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

import pytest

import app.main  # noqa: F401  (initialize packages in the app's import order)
from app.ai import agent_prompts as prompts
from app.ai.kbdojo_agents.registry import get_agent, has_agent
from app.ai_azure.engine import _get_agent_config

AGENT_KEYS = sorted(prompts.AGENT_SPECS)

# Logical names the runtime dispatches through AIServiceBase.run_agent —
# every one must resolve on the OpenAI registry (they always resolved on
# Azure, whose engine takes any catalog key).
DISPATCHED_AGENT_NAMES = [
    "kb_dojo",  # research_jobs, research_stages, parity endpoints
    "kb_it",  # OpenAIService.create_kb_article
    "query_planner",  # research_stages.plan_queries
    "standard_research",  # OpenAIService.research_topic
    "synthesizer",  # research_jobs deep pipeline
    "root_cause",  # OpenAIService.root_cause_analysis
    "issue_breakdown",  # OpenAIService.analyze_logs
]


@pytest.mark.unit
@pytest.mark.parametrize("key", AGENT_KEYS)
def test_openai_agent_uses_canonical_instructions(key):
    """The registry agent's instructions come verbatim from the catalog."""
    assert has_agent(key), f"OpenAI registry has no agent for logical name '{key}'"
    assert get_agent(key).instructions == prompts.agent_instructions(key)


@pytest.mark.unit
@pytest.mark.parametrize("key", AGENT_KEYS)
def test_azure_agent_uses_canonical_instructions(key):
    """The Azure engine resolves the same catalog text (Bing grounding wording)."""
    prompt, _ = _get_agent_config(key)
    assert prompt == prompts.agent_instructions(key, search_tool=prompts.AZURE_SEARCH_TOOL)


@pytest.mark.unit
@pytest.mark.parametrize("key", AGENT_KEYS)
def test_provider_instructions_identical_modulo_grounding(key):
    """OpenAI and Azure texts differ only in the grounding-tool wording."""
    spec = prompts.AGENT_SPECS[key]
    openai_text = prompts.agent_instructions(key)
    azure_text = prompts.agent_instructions(key, search_tool=prompts.AZURE_SEARCH_TOOL)
    if spec.search_tool:
        sentinel = "\x00SEARCH\x00"
        assert openai_text.replace(spec.search_tool, sentinel) == azure_text.replace(
            prompts.AZURE_SEARCH_TOOL, sentinel
        )
    else:
        assert openai_text == azure_text


@pytest.mark.unit
@pytest.mark.parametrize("key", AGENT_KEYS)
def test_azure_generation_params_come_from_catalog(key):
    """Azure temperature/max_tokens mirror the catalog spec."""
    spec = prompts.AGENT_SPECS[key]
    _, config = _get_agent_config(key)
    assert config["temperature"] == spec.temperature
    assert config["max_tokens"] == (spec.max_tokens or 3000)


@pytest.mark.unit
def test_model_map_covers_every_agent():
    assert set(prompts.AGENT_MODEL_MAP) == set(prompts.AGENT_SPECS)


@pytest.mark.unit
@pytest.mark.parametrize("name", DISPATCHED_AGENT_NAMES)
def test_dispatched_logical_names_resolve_on_openai_registry(name):
    """Every run_agent(...) name used by the runtime exists on both providers."""
    assert has_agent(name), f"run_agent('{name}') would fail in OpenAI mode"
    assert name in prompts.AGENT_SPECS
