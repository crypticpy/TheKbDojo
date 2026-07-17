"""
Azure AI Service Implementation

Implements Azure OpenAI services on the Responses API to conform to the
AIServiceBase interface.
"""

import asyncio
import json
import logging
from collections.abc import AsyncIterator
from typing import Any

from ..ai.output_normalizer import normalize_string_output
from ..ai_azure.client import get_azure_responses_client
from ..ai_azure.config import (
    AzureConfig,
    get_azure_config,
    get_deployment_name,
    is_reasoning_model,
)
from ..ai_azure.engine import run_azure_agent
from ..models.ai_models import (
    AgentContent,
    DualImproveRequest,
    DualImproveResponse,
    ImprovementVersion,
    ImproveRequest,
    ImproveResponse,
    Source,
)
from .base import AIServiceBase

logger = logging.getLogger(__name__)


class AzureAIService(AIServiceBase):
    """
    Azure AI service implementation.

    All generation goes through the Responses API (client.responses.create)
    against the Azure v1 endpoint — no chat-completions fallback.
    """

    def __init__(self):
        """Initialize Azure AI service."""
        self.config: AzureConfig | None = None
        self.client: Any = None
        try:
            self.config = get_azure_config()
            self.client = get_azure_responses_client(self.config)
            logger.info("Azure AI service initialized with Responses API")
        except Exception as e:
            logger.error(f"Failed to initialize Azure AI service: {e}")
            self.config = None
            self.client = None

    def get_service_name(self) -> str:
        """Get the name of the AI service provider."""
        return "Azure AI"

    def is_configured(self) -> bool:
        """Check if the service is properly configured."""
        return self.config is not None and self.client is not None

    def _request_kwargs(
        self, deployment: str, *, temperature: float, max_output_tokens: int
    ) -> dict[str, Any]:
        """Base Responses API kwargs; omits temperature for reasoning models."""
        kwargs: dict[str, Any] = {"model": deployment, "max_output_tokens": max_output_tokens}
        if not is_reasoning_model(deployment):
            kwargs["temperature"] = temperature
        return kwargs

    # === Text Improvement Methods ===

    async def improve_text(self, request: ImproveRequest) -> ImproveResponse:
        """Improve text using the Azure Responses API."""
        try:
            deployment = get_deployment_name("gpt-4o", self.config)

            response = await self.client.responses.create(
                instructions=(
                    "You are a knowledge-base rewriting assistant. Focus on clarity, conciseness, "
                    "and accuracy based on the user's prompt. Return fully structured HTML suitable "
                    "for direct rendering (<p>, <h3>, <ul>/<ol>, <li>, <strong>, <em>, <code>)."
                ),
                input=(
                    f"Please improve the following text based on this instruction: "
                    f"{request.prompt}\n\nText to improve:\n{request.selected_text}"
                ),
                **self._request_kwargs(deployment, temperature=0.7, max_output_tokens=2000),
            )

            normalized = normalize_string_output(response.output_text)
            return ImproveResponse(improved_text=normalized)

        except Exception as e:
            logger.error(f"Azure improve_text failed: {e}")
            raise

    async def dual_improve_text(self, request: DualImproveRequest) -> DualImproveResponse:
        """Generate two improvement versions using the Azure Responses API."""
        try:
            deployment = get_deployment_name("gpt-4o", self.config)

            concise_resp, detailed_resp = await asyncio.gather(
                self.client.responses.create(
                    instructions="Create a concise, focused version that maintains key information.",
                    input=f"Improve this text (concise version): {request.selected_text}",
                    **self._request_kwargs(deployment, temperature=0.7, max_output_tokens=1500),
                ),
                self.client.responses.create(
                    instructions="Create a comprehensive, detailed version with examples.",
                    input=f"Improve this text (detailed version): {request.selected_text}",
                    **self._request_kwargs(deployment, temperature=0.8, max_output_tokens=2500),
                ),
            )

            versions = [
                ImprovementVersion(
                    version_id="concise",
                    description="Concise Version - Direct and to the point",
                    improved_text=normalize_string_output(concise_resp.output_text),
                ),
                ImprovementVersion(
                    version_id="detailed",
                    description="Detailed Version - Comprehensive with explanations",
                    improved_text=normalize_string_output(detailed_resp.output_text),
                ),
            ]

            return DualImproveResponse(original_text=request.selected_text, versions=versions)

        except Exception as e:
            logger.error(f"Azure dual_improve_text failed: {e}")
            raise

    async def rewrite_text(
        self, text: str, style: str | None = None, tone: str | None = None
    ) -> str:
        """Rewrite text using the Azure Responses API."""
        try:
            deployment = get_deployment_name("gpt-4o", self.config)

            instructions = "Rewrite the following text"
            if style:
                instructions += f" in a {style} style"
            if tone:
                instructions += f" with a {tone} tone"

            response = await self.client.responses.create(
                instructions=instructions,
                input=text,
                **self._request_kwargs(deployment, temperature=0.8, max_output_tokens=2000),
            )

            return str(response.output_text)

        except Exception as e:
            logger.error(f"Azure rewrite_text failed: {e}")
            raise

    # === Agent Methods ===

    async def run_agent(
        self, agent_name: str, input_text: str, max_turns: int = 10
    ) -> tuple[AgentContent, list[Source] | None]:
        """Run an Azure AI agent with optional Bing grounding via tools."""
        try:
            output, sources = await run_azure_agent(agent_name, input_text)
            return output, sources
        except Exception as e:
            logger.error(f"Azure run_agent failed: {e}")
            raise

    async def stream_agent(self, agent_name: str, input_text: str) -> AsyncIterator[dict]:
        """Stream Azure AI agent responses."""
        try:
            deployment = get_deployment_name("gpt-5", self.config)

            stream = await self.client.responses.create(
                instructions=f"You are a {agent_name} specialist.",
                input=input_text,
                stream=True,
                **self._request_kwargs(deployment, temperature=0.7, max_output_tokens=3000),
            )

            async for event in stream:
                if event.type == "response.output_text.delta" and event.delta:
                    yield {"type": "content", "content": event.delta}

        except Exception as e:
            logger.error(f"Azure stream_agent failed: {e}")
            yield {"error": str(e)}

    # === Research Methods ===

    async def research_topic(
        self, query: str, depth: str = "standard"
    ) -> tuple[AgentContent, list[Source]]:
        """Research using Azure agent with Bing grounding where configured."""
        try:
            output, sources = await run_azure_agent("standard_research", query)
            return output, sources or []
        except Exception as e:
            logger.error(f"Azure research_topic failed: {e}")
            raise

    async def create_kb_article(self, content: str) -> dict:
        """Create KB article using Azure agent with Bing grounding support."""
        try:
            output, sources = await run_azure_agent(
                "kb_it", f"Create a ServiceNow KB article from: {content}"
            )
            try:
                result: dict = json.loads(output.content)
                return result
            except json.JSONDecodeError:
                return {
                    "kb_article": output.content,
                    "sources": [s.dict() if hasattr(s, "dict") else s for s in (sources or [])],
                    "metadata": {
                        "format": output.format.value,
                        "provider": "Azure AI",
                    },
                }
        except Exception as e:
            logger.error(f"Azure create_kb_article failed: {e}")
            raise

    # === Analysis Methods ===

    async def analyze_logs(self, log_text: str, analysis_type: str = "standard") -> dict:
        """Analyze logs via the shared issue_breakdown agent (same as OpenAI)."""
        try:
            output, _ = await run_azure_agent(
                "issue_breakdown", f"Analyze these logs for issues: {log_text[:5000]}"
            )

            return {
                "analysis": output.model_dump(),
                "type": analysis_type,
                "issues_found": "error" in output.content.lower(),
                "provider": "Azure AI",
            }

        except Exception as e:
            logger.error(f"Azure analyze_logs failed: {e}")
            raise

    async def root_cause_analysis(self, incident_description: str, logs: str | None = None) -> dict:
        """Perform RCA via the shared root_cause agent (same as OpenAI).

        The agent's structured RootCauseAnalysisResponse JSON rides in the
        output's ``metadata["raw_json"]`` for consumers that unpack it.
        """
        try:
            input_text = f"Incident: {incident_description}"
            if logs:
                input_text += f"\n\nLogs:\n{logs[:3000]}"

            output, _ = await run_azure_agent("root_cause", input_text)

            return {
                "analysis": output.model_dump(),
                "incident": incident_description,
                "has_logs": bool(logs),
                "provider": "Azure AI",
            }

        except Exception as e:
            logger.error(f"Azure root_cause_analysis failed: {e}")
            raise

    # === Utility Methods ===

    async def get_model_info(self, model_name: str) -> dict:
        """Get Azure model information."""
        deployment = get_deployment_name(model_name, self.config)
        return {
            "provider": "Azure AI",
            "model": model_name,
            "deployment": deployment,
            "available": True,  # Would check actual deployment status in production
            "endpoint": self.config.endpoint if self.config else "Not configured",
        }

    async def health_check(self) -> dict:
        """Check Azure AI service health."""
        try:
            if not self.is_configured() or self.config is None:
                return {
                    "status": "not_configured",
                    "provider": "Azure AI",
                    "configured": False,
                    "error": "Azure AI service not configured",
                }

            # Try a minimal API call
            deployment = get_deployment_name("gpt-4o", self.config)
            _ = await self.client.responses.create(
                model=deployment, input="ping", max_output_tokens=16
            )

            return {
                "status": "healthy",
                "provider": "Azure AI",
                "configured": True,
                "endpoint": self.config.endpoint,
                "deployment_tested": deployment,
            }
        except Exception as e:
            return {
                "status": "unhealthy",
                "provider": "Azure AI",
                "configured": self.is_configured(),
                "error": str(e),
            }
