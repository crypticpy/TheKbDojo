# backend/app/api/ai/sync_ops.py
"""Synchronous request/response AI operations (WP-5.2 split).

Text improvement, rewrite, one-shot research, and one-shot analysis:
everything that answers within the request instead of spawning a job.
"""

import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException

from ...ai.errors import AgentExecutionError, log_agent_failure
from ...models.ai_models import (
    DualImproveRequest,
    DualImproveResponse,
    ImproveRequest,
    ImproveResponse,
)
from ...services import AIServiceBase, get_ai_service_dependency
from ..common import client as openai_client_mod

logger = logging.getLogger(__name__)

router = APIRouter(tags=["AI Services"])


# === Text Improvement Endpoints ===


@router.post("/improve", response_model=ImproveResponse)
async def improve_text(
    request: ImproveRequest, ai_service: AIServiceBase = Depends(get_ai_service_dependency)
) -> ImproveResponse:
    """
    Improve text using the configured AI service.

    Automatically routes to OpenAI or Azure based on configuration.
    """
    # The OpenAI provider depends on the module-level client built at import
    # time; read it dynamically (tests patch it) and fail fast with a clear
    # 503 when it is absent. Other providers carry their own configuration.
    if (
        ai_service.get_service_name() == "OpenAI"
        and getattr(openai_client_mod, "OPENAI_CLIENT", None) is None
    ):
        raise HTTPException(status_code=503, detail="OpenAI client is not available")

    try:
        logger.info(f"Processing improve request with {ai_service.get_service_name()}")
        result = await ai_service.improve_text(request)
        return result
    except HTTPException as he:
        # Preserve upstream HTTP semantics (e.g., 503 when OpenAI client is unavailable)
        raise he
    except Exception as e:
        logger.error(f"Improve text failed: {e}")
        raise HTTPException(status_code=500, detail=str(e)) from e


@router.post("/dual-improve", response_model=DualImproveResponse)
async def dual_improve_text(
    request: DualImproveRequest, ai_service: AIServiceBase = Depends(get_ai_service_dependency)
) -> DualImproveResponse:
    """
    Generate two improvement versions using the configured AI service.
    """
    try:
        logger.info(f"Processing dual improve request with {ai_service.get_service_name()}")
        result = await ai_service.dual_improve_text(request)
        return result
    except Exception as e:
        logger.error(f"Dual improve text failed: {e}")
        raise HTTPException(status_code=500, detail=str(e)) from e


@router.post("/rewrite")
async def rewrite_text(
    request: dict[str, Any], ai_service: AIServiceBase = Depends(get_ai_service_dependency)
) -> dict[str, str]:
    """
    Rewrite text using the configured AI service.
    """
    try:
        text = request.get("text", "")
        style = request.get("style")
        tone = request.get("tone")

        logger.info(f"Processing rewrite request with {ai_service.get_service_name()}")
        result = await ai_service.rewrite_text(text, style, tone)

        return {"rewritten_text": result}
    except Exception as e:
        logger.error(f"Rewrite text failed: {e}")
        raise HTTPException(status_code=500, detail=str(e)) from e


# === Research Endpoints ===


@router.post("/research")
async def research_topic(
    request: dict[str, Any], ai_service: AIServiceBase = Depends(get_ai_service_dependency)
) -> dict[str, Any]:
    """
    Research a topic using the configured AI service.
    """
    try:
        query = request.get("query", "")
        depth = request.get("depth", "standard")

        logger.info(f"Processing research request with {ai_service.get_service_name()}")
        content, sources = await ai_service.research_topic(query, depth)

        return {
            "content": content,
            "sources": [s.dict() if hasattr(s, "dict") else s for s in sources],
            "provider": ai_service.get_service_name(),
        }
    except AgentExecutionError as e:
        log_agent_failure(logger, e)
        raise HTTPException(status_code=e.http_status, detail=e.message) from e
    except Exception as e:
        logger.error(f"Research topic failed: {e}")
        raise HTTPException(status_code=500, detail=str(e)) from e


# === Analysis Endpoints ===


@router.post("/analyze-logs")
async def analyze_logs(
    request: dict[str, Any], ai_service: AIServiceBase = Depends(get_ai_service_dependency)
) -> dict[str, Any]:
    """
    Analyze logs using the configured AI service.
    """
    try:
        log_text = request.get("log_text", "")
        analysis_type = request.get("analysis_type", "standard")

        logger.info(f"Processing log analysis with {ai_service.get_service_name()}")
        result = await ai_service.analyze_logs(log_text, analysis_type)

        return {**result, "provider": ai_service.get_service_name()}
    except AgentExecutionError as e:
        log_agent_failure(logger, e)
        raise HTTPException(status_code=e.http_status, detail=e.message) from e
    except Exception as e:
        logger.error(f"Analyze logs failed: {e}")
        raise HTTPException(status_code=500, detail=str(e)) from e


@router.post("/root-cause-analysis")
async def root_cause_analysis(
    request: dict[str, Any], ai_service: AIServiceBase = Depends(get_ai_service_dependency)
) -> dict[str, Any]:
    """
    Perform root cause analysis using the configured AI service.
    """
    try:
        incident = request.get("incident_description", "")
        logs = request.get("logs")

        logger.info(f"Processing RCA with {ai_service.get_service_name()}")
        result = await ai_service.root_cause_analysis(incident, logs)

        return {**result, "provider": ai_service.get_service_name()}
    except AgentExecutionError as e:
        log_agent_failure(logger, e)
        raise HTTPException(status_code=e.http_status, detail=e.message) from e
    except Exception as e:
        logger.error(f"Root cause analysis failed: {e}")
        raise HTTPException(status_code=500, detail=str(e)) from e
