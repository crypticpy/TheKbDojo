"""IssueBreakdownAgent - Analyzes technical problems for root causes."""

from agents import ModelSettings
from pydantic import BaseModel, Field

from ..agent_prompts import AGENT_SPECS, agent_instructions
from .base import AgentConfig, build_agent
from .registry import register_agent_builder

# --- Pydantic Models for Structured Output ---


class RootCauseHypothesis(BaseModel):
    """Defines the structure for a single root cause hypothesis."""

    hypothesis: str = Field(
        ..., description="A specific technical explanation of what might be causing the issue."
    )
    supporting_evidence: list[str] = Field(
        ..., description="Evidence from the issue description that supports this hypothesis."
    )
    confidence: int = Field(
        ..., description="A number from 0-100 indicating confidence in this hypothesis."
    )
    validation_steps: list[str] = Field(
        ..., description="Technical steps that would validate or invalidate this hypothesis."
    )


class Config:
    arbitrary_types_allowed = False
    # No custom json_encoders needed as all fields are serializable.


class IssueBreakdownOutput(BaseModel):
    """Defines the expected JSON output structure for the IssueBreakdownAgent."""

    issue_summary: str = Field(
        ..., description="A precise technical summary of the observed problem."
    )
    evidence_collected: list[str] = Field(
        ..., description="A list of all technical evidence extracted from the issue description."
    )
    root_cause_hypotheses: list[RootCauseHypothesis] = Field(
        ..., description="An array of root cause hypotheses."
    )
    system_components: list[str] = Field(
        ...,
        description="A list of the specific technical components, systems, or technologies involved.",
    )
    search_queries: list[str] = Field(
        ...,
        description="A list of 3-5 technical search queries focused on investigating the hypotheses.",
    )


# --- Agent Instructions ---

_SPEC = AGENT_SPECS["issue_breakdown"]

INSTRUCTIONS = agent_instructions("issue_breakdown")

# --- Agent Configuration and Instantiation ---

config = AgentConfig(
    name="IssueBreakdownAgent",
    instructions=INSTRUCTIONS,
    model="gpt-4o",
    model_settings=ModelSettings(temperature=_SPEC.temperature),
    tools=[],
    output_type=IssueBreakdownOutput,  # Specify the Pydantic model for structured output
)
agent = build_agent(config)


@register_agent_builder("IssueBreakdownAgent")
@register_agent_builder("issue_breakdown")
def build_issue_breakdown_agent():
    """
    Returns the IssueBreakdownAgent instance.

    :return: The singleton IssueBreakdownAgent instance.
    """
    return agent


__all__ = ["IssueBreakdownOutput", "RootCauseHypothesis", "agent"]
