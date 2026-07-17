"""
Base Abstract Interface for AI Services

Defines the contract that all AI service implementations must follow.
"""

from abc import ABC, abstractmethod
from collections.abc import AsyncIterator

from ..models.ai_models import (
    AgentContent,
    DualImproveRequest,
    DualImproveResponse,
    ImproveRequest,
    ImproveResponse,
    Source,
)


class AIServiceBase(ABC):
    """
    Abstract base class for AI service implementations.

    All AI services (OpenAI, Azure, etc.) must implement this interface
    to ensure compatibility with the application.
    """

    @abstractmethod
    def get_service_name(self) -> str:
        """Get the name of the AI service provider."""
        pass

    @abstractmethod
    def is_configured(self) -> bool:
        """Check if the service is properly configured."""
        pass

    # === Text Improvement Methods ===

    @abstractmethod
    async def improve_text(self, request: ImproveRequest) -> ImproveResponse:
        """
        Improve text based on user prompt.

        Args:
            request: Text improvement request

        Returns:
            ImproveResponse: Improved text response
        """
        pass

    @abstractmethod
    async def dual_improve_text(self, request: DualImproveRequest) -> DualImproveResponse:
        """
        Generate two improvement versions of text.

        Args:
            request: Dual improvement request

        Returns:
            DualImproveResponse: Two versions of improved text
        """
        pass

    @abstractmethod
    async def rewrite_text(
        self, text: str, style: str | None = None, tone: str | None = None
    ) -> str:
        """
        Completely rewrite text with optional style/tone.

        Args:
            text: Text to rewrite
            style: Optional writing style
            tone: Optional tone of voice

        Returns:
            str: Rewritten text
        """
        pass

    # === Agent Methods ===

    @abstractmethod
    async def run_agent(
        self, agent_name: str, input_text: str, max_turns: int = 10
    ) -> tuple[AgentContent, list[Source] | None]:
        """
        Run a named agent with given input.

        Args:
            agent_name: Name of the agent to run
            input_text: Input for the agent
            max_turns: Maximum conversation turns

        Returns:
            Tuple of (output text, optional sources)
        """
        pass

    @abstractmethod
    def stream_agent(self, agent_name: str, input_text: str) -> AsyncIterator[dict]:
        """
        Stream agent responses.

        Args:
            agent_name: Name of the agent to run
            input_text: Input for the agent

        Yields:
            Stream events from agent execution
        """
        pass

    # === Research Methods ===

    @abstractmethod
    async def research_topic(
        self, query: str, depth: str = "standard"
    ) -> tuple[AgentContent, list[Source]]:
        """
        Research a topic with web search.

        Args:
            query: Research query
            depth: Research depth (standard, deep, comprehensive)

        Returns:
            Tuple of (research content, sources)
        """
        pass

    @abstractmethod
    async def create_kb_article(self, content: str) -> dict:
        """
        Create a knowledge base article from content.

        Args:
            content: Source content for KB article

        Returns:
            dict: KB article with metadata
        """
        pass

    # === Analysis Methods ===

    @abstractmethod
    async def analyze_logs(self, log_text: str, analysis_type: str = "standard") -> dict:
        """
        Analyze log files for issues.

        Args:
            log_text: Log content to analyze
            analysis_type: Type of analysis

        Returns:
            dict: Analysis results
        """
        pass

    @abstractmethod
    async def root_cause_analysis(self, incident_description: str, logs: str | None = None) -> dict:
        """
        Perform root cause analysis.

        Args:
            incident_description: Description of incident
            logs: Optional relevant logs

        Returns:
            dict: RCA results
        """
        pass

    # === Utility Methods ===

    @abstractmethod
    async def get_model_info(self, model_name: str) -> dict:
        """
        Get information about a specific model.

        Args:
            model_name: Name of the model

        Returns:
            dict: Model information
        """
        pass

    @abstractmethod
    async def health_check(self) -> dict:
        """
        Check service health status.

        Returns:
            dict: Health status information
        """
        pass
