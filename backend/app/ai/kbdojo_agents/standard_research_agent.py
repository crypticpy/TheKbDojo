"""StandardResearchAgent - PROMPT CONTENT PRESERVED EXACTLY."""

from agents import ModelSettings, WebSearchTool

from ...models.ai_models import StructuredResearchOutput
from ..agent_prompts import AGENT_SPECS, agent_instructions
from .base import AgentConfig, build_agent
from .registry import register_agent_builder

_SPEC = AGENT_SPECS["standard_research"]

instructions = agent_instructions("standard_research")

config = AgentConfig(
    name="StandardResearchAgent",
    instructions=instructions,
    model="gpt-4o",
    model_settings=ModelSettings(
        temperature=_SPEC.temperature, max_tokens=_SPEC.max_tokens, tool_choice="required"
    ),
    output_type=StructuredResearchOutput,
    tools=[WebSearchTool()],
)
agent = build_agent(config)


@register_agent_builder("standard_research")
def build_standard_research():
    """Builder alias used by research endpoints."""
    return agent


# Optional: keep canonical name as well
@register_agent_builder("StandardResearchAgent")
def build_standard_research_canonical():
    return agent


__all__ = ["agent"]
