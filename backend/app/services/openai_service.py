"""
OpenAI Service Implementation

Wraps existing OpenAI functionality to conform to the AIServiceBase interface.
"""

import logging
import os
from collections.abc import AsyncIterator
from typing import Any

from ..ai.engine import run_agent_task, stream_agent_task
from ..ai.kbdojo_agents.registry import get_agent, has_agent
from ..ai.output_normalizer import normalize_string_output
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


class OpenAIService(AIServiceBase):
    """
    OpenAI service implementation.

    This class wraps the existing OpenAI functionality to provide
    a consistent interface through AIServiceBase.
    """

    def __init__(self):
        """Initialize OpenAI service."""
        # Use API layer's client accessor to align error semantics under tests
        # This ensures missing client surfaces as HTTP 503 with expected detail.
        from ..api.common.client import (
            get_async_openai_client as get_api_openai_client,  # local import to avoid cycles
        )

        try:
            self.client = get_api_openai_client()
        except Exception:
            # Defer raising; factory will call is_configured and raise a 503 via dependency
            # Methods below will also re-fetch client to maintain behavior.
            self.client = None
        logger.info("OpenAI service initialized")

    def get_service_name(self) -> str:
        """Get the name of the AI service provider."""
        return "OpenAI"

    def is_configured(self) -> bool:
        """Check if the service is properly configured."""
        return bool(os.getenv("OPENAI_API_KEY")) and self.client is not None

    # === Text Improvement Methods ===

    async def improve_text(self, request: ImproveRequest) -> ImproveResponse:
        """Improve text using OpenAI Responses API."""
        try:
            # Use API common client to propagate 503 when unavailable (expected by tests)
            from ..api.common.client import get_async_openai_client as get_api_openai_client

            client = get_api_openai_client()

            input_text = (
                f"Original text:\n---\n{request.selected_text}\n---\n\n"
                f"User instruction:\n---\n{request.prompt}\n---"
            )

            response = await client.responses.create(
                model="gpt-4o",
                instructions=(
                    "You are a knowledge-base rewriting assistant. "
                    "Focus on clarity, conciseness, and accuracy based on the user's prompt. "
                    "Return fully-rendered HTML suitable for direct insertion into a rich-text editor, "
                    "using <p>, <h2>, <ul>/<ol>, <li>, <strong>, <em>, and <code> as needed."
                ),
                input=input_text,
                temperature=0.7,
            )

            improved_text = getattr(response, "output_text", None)
            if not improved_text:
                try:
                    improved_text = response.content[0].text
                except Exception:
                    improved_text = request.selected_text

            normalized = normalize_string_output(improved_text)
            return ImproveResponse(improved_text=normalized)

        except Exception as e:
            logger.error(f"OpenAI improve_text failed: {e}")
            raise

    async def dual_improve_text(self, request: DualImproveRequest) -> DualImproveResponse:
        """Generate two improvement versions using OpenAI."""
        try:
            from ..api.common.client import get_async_openai_client as get_api_openai_client

            client = get_api_openai_client()

            concise_resp = await client.responses.create(
                model="gpt-4o",
                instructions=(
                    "Create a concise HTML revision of the content, preserving key information and "
                    "rendering the response with semantic tags (<p>, <ul>, <li>, <strong>, <code>)."
                ),
                input=(
                    f"Original text:\n---\n{request.selected_text}\n---\n\n"
                    f"User instruction:\n---\n{request.prompt}\n---"
                ),
                temperature=0.7,
            )

            detailed_resp = await client.responses.create(
                model="gpt-4o",
                instructions=(
                    "Create a comprehensive HTML revision with explanatory details, structured headings, "
                    "lists, and callouts as appropriate."
                ),
                input=(
                    f"Original text:\n---\n{request.selected_text}\n---\n\n"
                    f"User instruction:\n---\n{request.prompt}\n---"
                ),
                temperature=0.8,
            )

            def _extract_text(r: Any, fallback: str) -> str:
                text = getattr(r, "output_text", None)
                if text:
                    return str(text)
                try:
                    return str(r.content[0].text)
                except Exception:
                    return fallback

            concise_text = _extract_text(concise_resp, request.selected_text)
            detailed_text = _extract_text(detailed_resp, request.selected_text)

            # Preserve existing response structure
            versions = [
                ImprovementVersion(
                    version_id="concise",
                    description="Concise Version - Direct and to the point",
                    improved_text=normalize_string_output(concise_text),
                ),
                ImprovementVersion(
                    version_id="detailed",
                    description="Detailed Version - Comprehensive with explanations",
                    improved_text=normalize_string_output(detailed_text),
                ),
            ]

            return DualImproveResponse(
                original_text=request.selected_text,
                versions=versions,
            )

        except Exception as e:
            logger.error(f"OpenAI dual_improve_text failed: {e}")
            raise

    async def rewrite_text(
        self, text: str, style: str | None = None, tone: str | None = None
    ) -> str:
        """Rewrite text using OpenAI."""
        try:
            from ..api.common.client import get_async_openai_client as get_api_openai_client

            client = get_api_openai_client()

            instructions = "Rewrite the following text"
            if style:
                instructions += f" in a {style} style"
            if tone:
                instructions += f" with a {tone} tone"

            response = await client.responses.create(
                model="gpt-4o",
                instructions=instructions,
                input=text,
                temperature=0.8,
            )

            out = getattr(response, "output_text", None)
            if out:
                return str(out)
            try:
                return str(response.content[0].text)
            except Exception:
                return text

        except Exception as e:
            logger.error(f"OpenAI rewrite_text failed: {e}")
            raise

    # === Agent Methods ===

    async def run_agent(
        self, agent_name: str, input_text: str, max_turns: int = 10
    ) -> tuple[AgentContent, list[Source] | None]:
        """Run an OpenAI agent."""
        try:
            if not has_agent(agent_name):
                raise ValueError(f"Agent '{agent_name}' not found")

            agent = get_agent(agent_name)
            output, sources = await run_agent_task(agent, input_text, max_turns)
            return output, sources

        except Exception as e:
            logger.error(f"OpenAI run_agent failed: {e}")
            raise

    async def stream_agent(self, agent_name: str, input_text: str) -> AsyncIterator[dict]:
        """Stream OpenAI agent responses."""
        try:
            if not has_agent(agent_name):
                raise ValueError(f"Agent '{agent_name}' not found")

            agent = get_agent(agent_name)
            async for event in stream_agent_task(agent, input_text):
                yield event

        except Exception as e:
            logger.error(f"OpenAI stream_agent failed: {e}")
            yield {"error": str(e)}

    # === Research Methods ===

    async def research_topic(
        self, query: str, depth: str = "standard"
    ) -> tuple[AgentContent, list[Source]]:
        """Research using OpenAI with WebSearchTool."""
        try:
            # Use the standard research agent
            output, sources = await self.run_agent("standard_research", query)
            return output, sources or []

        except Exception as e:
            logger.error(f"OpenAI research_topic failed: {e}")
            raise

    async def create_kb_article(self, content: str) -> dict:
        """Create KB article using OpenAI KB-IT agent."""
        try:
            output, sources = await self.run_agent(
                "kb_it", f"Create a ServiceNow KB article from: {content}"
            )

            # Parse the output (should be JSON)
            import json

            try:
                result: dict[str, Any] = json.loads(output.content)
                return result
            except json.JSONDecodeError:
                return {
                    "kb_article": output.content,
                    "sources": sources or [],
                    "metadata": {"format": output.format.value, "provider": "OpenAI"},
                }

        except Exception as e:
            logger.error(f"OpenAI create_kb_article failed: {e}")
            raise

    # === Analysis Methods ===

    async def analyze_logs(self, log_text: str, analysis_type: str = "standard") -> dict:
        """Analyze logs using OpenAI."""
        try:
            output, _ = await self.run_agent(
                "issue_breakdown", f"Analyze these logs for issues: {log_text[:5000]}"
            )

            return {
                "analysis": output.model_dump(),
                "type": analysis_type,
                "issues_found": "error" in output.content.lower(),
            }

        except Exception as e:
            logger.error(f"OpenAI analyze_logs failed: {e}")
            raise

    async def root_cause_analysis(self, incident_description: str, logs: str | None = None) -> dict:
        """Perform RCA using OpenAI."""
        try:
            input_text = f"Incident: {incident_description}"
            if logs:
                input_text += f"\n\nLogs:\n{logs[:3000]}"

            output, _ = await self.run_agent("root_cause", input_text)

            return {
                "analysis": output.model_dump(),
                "incident": incident_description,
                "has_logs": bool(logs),
            }

        except Exception as e:
            logger.error(f"OpenAI root_cause_analysis failed: {e}")
            raise

    # === Utility Methods ===

    async def get_model_info(self, model_name: str) -> dict:
        """Get OpenAI model information."""
        return {
            "provider": "OpenAI",
            "model": model_name,
            "available": model_name in ["gpt-4o", "gpt-5", "gpt-5-mini", "o3-mini"],
            "endpoint": "api.openai.com",
        }

    async def health_check(self) -> dict:
        """Check OpenAI service health."""
        try:
            from ..api.common.client import get_async_openai_client as get_api_openai_client

            client = get_api_openai_client()
            # Try a minimal API call
            _ = await client.models.list()
            return {
                "status": "healthy",
                "provider": "OpenAI",
                "configured": self.is_configured(),
                "models_available": True,
            }
        except Exception as e:
            return {
                "status": "unhealthy",
                "provider": "OpenAI",
                "configured": self.is_configured(),
                "error": str(e),
            }
