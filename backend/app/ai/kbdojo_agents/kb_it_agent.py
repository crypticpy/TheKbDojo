"""KB-IT Agent - Creates ServiceNow KCS format KB articles with verified sources."""

from agents import ModelSettings, WebSearchTool
from pydantic import BaseModel

from ..agent_prompts import AGENT_SPECS, agent_instructions
from .base import AgentConfig, build_agent
from .registry import register_agent_builder


class KBArticleSource(BaseModel):
    """Source information for the KB article"""

    title: str
    url: str
    snippet: str
    vendor: bool = False
    relevance: float = 0.5


class KBArticleMetadata(BaseModel):
    """Metadata for KB article generation"""

    processing_time: float = 0.0
    source_count: int = 0
    article_length: int = 0
    version: str = "1.0"


class KBArticleOutput(BaseModel):
    """Output structure for KB-IT agent"""

    kb_article: str  # HTML formatted KB article
    sources: list[KBArticleSource]
    metadata: KBArticleMetadata


_SPEC = AGENT_SPECS["kb_it"]

INSTRUCTIONS = agent_instructions("kb_it")

config = AgentConfig(
    name="KB-IT Agent",
    instructions=INSTRUCTIONS,
    model="gpt-4o",
    model_settings=ModelSettings(
        temperature=_SPEC.temperature, max_tokens=_SPEC.max_tokens, tool_choice="required"
    ),
    output_type=KBArticleOutput,
    tools=[WebSearchTool()],
)

# Create the agent using the SDK
agent = build_agent(config)


@register_agent_builder("KBITAgent")
@register_agent_builder("kb_it")
def build_kb_it_agent():
    """Build and return a KB-IT agent instance"""
    return agent  # Return the pre-built agent, not a new instance


__all__ = ["KBArticleOutput", "agent"]
