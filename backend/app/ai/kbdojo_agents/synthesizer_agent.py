"""Defines the SynthesizerAgent, responsible for compiling multiple research summaries into a single, cohesive HTML report."""

from agents import ModelSettings

from ...models.ai_models import StructuredResearchOutput
from ..agent_prompts import AGENT_SPECS, agent_instructions
from .base import AgentConfig, build_agent
from .registry import register_agent_builder

_SPEC = AGENT_SPECS["synthesizer"]

instructions = agent_instructions("synthesizer")

config = AgentConfig(
    name="SynthesizerAgent",
    instructions=instructions,
    model="gpt-4o",
    model_settings=ModelSettings(temperature=_SPEC.temperature, max_tokens=_SPEC.max_tokens),
    output_type=StructuredResearchOutput,
    tools=[],
)


@register_agent_builder("SynthesizerAgent")
@register_agent_builder("synthesizer")
def build_synthesizer_agent():
    """
    Builder for the SynthesizerAgent. Returns a new synthesizer agent instance.
    """
    return build_agent(config)


__all__ = ["build_synthesizer_agent"]
