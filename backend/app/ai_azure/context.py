"""
Azure AI Context Management

Provides context for Azure AI agents, similar to KBDojoContext for OpenAI agents.
"""

import logging
from dataclasses import dataclass, field
from typing import Any

logger = logging.getLogger(__name__)


@dataclass
class AzureAIContext:
    """
    Context object for Azure AI agents.

    This context is passed to Azure agents and tools to provide
    shared state and configuration throughout execution.
    """

    # Azure-specific configuration
    deployment_name: str | None = None
    api_version: str = "2024-05-01-preview"

    # Grounding configuration
    use_bing_grounding: bool = False
    bing_search_params: dict[str, Any] = field(default_factory=dict)

    # Prompt Flow integration
    use_prompt_flow: bool = False
    prompt_flow_id: str | None = None

    # Content filtering
    content_filter_enabled: bool = True
    content_filter_severity: str = "medium"

    # Execution metadata
    metadata: dict[str, Any] = field(default_factory=dict)

    # Collected sources (for research agents)
    sources: list[dict[str, Any]] = field(default_factory=list)

    # Token tracking
    total_tokens: int = 0
    prompt_tokens: int = 0
    completion_tokens: int = 0

    # Cost tracking (Azure-specific)
    estimated_cost: float = 0.0

    def add_source(self, title: str, url: str, snippet: str, **kwargs):
        """
        Add a source to the context.

        Args:
            title: Source title
            url: Source URL
            snippet: Content snippet
            **kwargs: Additional source metadata
        """
        source = {"title": title, "url": url, "snippet": snippet, **kwargs}
        self.sources.append(source)
        logger.debug(f"Added source to context: {title}")

    def update_token_usage(self, prompt_tokens: int = 0, completion_tokens: int = 0):
        """
        Update token usage statistics.

        Args:
            prompt_tokens: Number of prompt tokens used
            completion_tokens: Number of completion tokens generated
        """
        self.prompt_tokens += prompt_tokens
        self.completion_tokens += completion_tokens
        self.total_tokens = self.prompt_tokens + self.completion_tokens

        # Estimate cost (example rates, adjust based on actual Azure pricing)
        # GPT-4o: $0.005 per 1K prompt tokens, $0.015 per 1K completion tokens
        prompt_cost = (prompt_tokens / 1000) * 0.005
        completion_cost = (completion_tokens / 1000) * 0.015
        self.estimated_cost += prompt_cost + completion_cost

        logger.debug(
            f"Token usage updated - Prompt: {self.prompt_tokens}, "
            f"Completion: {self.completion_tokens}, "
            f"Estimated cost: ${self.estimated_cost:.4f}"
        )

    def get_bing_search_config(self) -> dict[str, Any]:
        """
        Get Bing Search configuration for grounding.

        Returns:
            Dict containing Bing Search parameters
        """
        default_params = {"count": 10, "offset": 0, "mkt": "en-US", "safesearch": "Moderate"}
        return {**default_params, **self.bing_search_params}

    def to_dict(self) -> dict[str, Any]:
        """
        Convert context to dictionary for serialization.

        Returns:
            Dict representation of context
        """
        return {
            "deployment_name": self.deployment_name,
            "api_version": self.api_version,
            "use_bing_grounding": self.use_bing_grounding,
            "sources_collected": len(self.sources),
            "total_tokens": self.total_tokens,
            "estimated_cost": self.estimated_cost,
            "metadata": self.metadata,
        }


def create_azure_context(**kwargs) -> AzureAIContext:
    """
    Factory function to create Azure AI context with defaults.

    Args:
        **kwargs: Context parameters to override defaults

    Returns:
        AzureAIContext: Configured context instance
    """
    return AzureAIContext(**kwargs)
