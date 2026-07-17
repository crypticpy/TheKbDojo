"""RootCauseAgent - Performs deep technical investigation for root cause analysis."""

from agents import ModelSettings, WebSearchTool
from pydantic import BaseModel, Field

from ..agent_prompts import AGENT_SPECS, agent_instructions
from .base import AgentConfig, build_agent
from .registry import register_agent_builder

# --- Pydantic Model for Structured Output ---


class RootCauseAnalysisResponse(BaseModel):
    """Defines the expected JSON output structure for the RootCauseAgent."""

    analysis_summary: str = Field(
        ...,
        description="HTML-formatted forensic analysis documenting the investigation process, evidence examined, and findings.",
    )
    possible_causes: list[str] = Field(
        ...,
        description="A list of validated root causes in order of certainty, with each cause precisely describing the specific technical fault.",
    )
    solution_steps: str = Field(
        ...,
        description="HTML-formatted content containing Mermaid diagrams, technical validation steps, and remediation procedures.",
    )
    sources: list[str] = Field(
        ..., description="A list of all reference sources used in the investigation."
    )


# --- Agent Instructions ---

_SPEC = AGENT_SPECS["root_cause"]

instructions = agent_instructions("root_cause")

# --- Agent Configuration and Instantiation ---

config = AgentConfig(
    name="RootCauseAgent",
    instructions=instructions,
    model="gpt-4o",
    model_settings=ModelSettings(temperature=_SPEC.temperature, max_tokens=_SPEC.max_tokens),
    tools=[WebSearchTool()],
    output_type=RootCauseAnalysisResponse,  # Specify the Pydantic model
)


@register_agent_builder("RootCauseAgent")
@register_agent_builder("root_cause")
def build_root_cause_agent():
    """
    Builder for the RootCauseAgent. Returns a new root cause agent instance.
    """
    return build_agent(config)


__all__ = ["RootCauseAnalysisResponse", "build_root_cause_agent"]
