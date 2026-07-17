"""
Azure Agent Base Configuration

Provides base configuration and factory for Azure AI agents.
"""

import logging
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

logger = logging.getLogger(__name__)


@dataclass
class AzureAgentConfig:
    """
    Configuration for Azure AI agents.

    Unlike OpenAI agents that use the agents SDK, Azure agents
    are configured to work with Azure OpenAI and Azure AI services.
    """

    name: str
    """The name of the agent."""

    instructions: str
    """System prompt/instructions for the agent."""

    deployment_name: str | None = None
    """Azure deployment name (if not specified, uses default based on model)."""

    model: str = "gpt-4o"
    """Model identifier (mapped to deployment)."""

    temperature: float = 0.7
    """Temperature for generation."""

    max_tokens: int = 3000
    """Maximum tokens for response."""

    # Azure-specific features
    use_bing_grounding: bool = False
    """Enable Bing Search grounding for current information."""

    use_prompt_flow: bool = False
    """Use Azure Prompt Flow for orchestration."""

    prompt_flow_id: str | None = None
    """Prompt Flow deployment ID."""

    # Tool configuration
    tools: list[str] = field(default_factory=list)
    """List of tool names the agent can use."""

    # Response format
    json_output: bool = False
    """Expect JSON formatted output."""

    response_schema: dict[str, Any] | None = None
    """Optional JSON schema for structured output."""

    # Metadata
    metadata: dict[str, Any] = field(default_factory=dict)
    """Additional agent metadata."""

    def to_dict(self) -> dict[str, Any]:
        """Convert configuration to dictionary."""
        return {
            "name": self.name,
            "model": self.model,
            "deployment_name": self.deployment_name,
            "temperature": self.temperature,
            "max_tokens": self.max_tokens,
            "use_bing_grounding": self.use_bing_grounding,
            "tools": self.tools,
            "json_output": self.json_output,
            "metadata": self.metadata,
        }


@dataclass
class AzureAgent:
    """
    Azure AI Agent instance.

    This is a lightweight wrapper that holds configuration
    and execution functions for Azure agents.
    """

    config: AzureAgentConfig
    """Agent configuration."""

    execute: Callable | None = None
    """Custom execution function (optional)."""

    def __post_init__(self):
        """Validate agent configuration."""
        if not self.config.name:
            raise ValueError("Agent name is required")
        if not self.config.instructions:
            raise ValueError("Agent instructions are required")

        logger.info(f"Azure agent '{self.config.name}' initialized")

    async def run(self, input_text: str, context: Any | None = None) -> Any:
        """
        Run the agent with given input.

        Args:
            input_text: Input for the agent
            context: Optional execution context

        Returns:
            Agent execution result
        """
        if self.execute:
            return await self.execute(input_text, context, self.config)
        else:
            # Default execution using Azure engine
            from ..engine import run_azure_agent

            return await run_azure_agent(self.config.name, input_text, context=context)

    def get_info(self) -> dict[str, Any]:
        """Get agent information."""
        return {
            "name": self.config.name,
            "type": "Azure AI Agent",
            "model": self.config.model,
            "deployment": self.config.deployment_name,
            "has_tools": len(self.config.tools) > 0,
            "tools": self.config.tools,
            "grounding_enabled": self.config.use_bing_grounding,
            "metadata": self.config.metadata,
        }


def create_azure_agent(config: AzureAgentConfig, execute: Callable | None = None) -> AzureAgent:
    """
    Factory function to create an Azure agent.

    Args:
        config: Agent configuration
        execute: Optional custom execution function

    Returns:
        AzureAgent: Configured agent instance
    """
    return AzureAgent(config=config, execute=execute)
