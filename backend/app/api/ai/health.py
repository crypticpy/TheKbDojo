# backend/app/api/ai/health.py
"""Service health, info, and model metadata endpoints (WP-5.2 split)."""

import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException

from ...services import AIServiceBase, get_ai_service_dependency

logger = logging.getLogger(__name__)

router = APIRouter(tags=["AI Services"])


@router.get("/health")
async def health_check(
    ai_service: AIServiceBase = Depends(get_ai_service_dependency),
) -> dict[str, Any]:
    """
    Check health status of the configured AI service.

    Returns service health information including provider name and status.
    """
    try:
        health = await ai_service.health_check()
        return {"service": ai_service.get_service_name(), **health}
    except Exception as e:
        logger.error(f"Health check failed: {e}")
        raise HTTPException(status_code=503, detail=str(e)) from e


@router.get("/info")
async def service_info(
    ai_service: AIServiceBase = Depends(get_ai_service_dependency),
) -> dict[str, Any]:
    """
    Get information about the configured AI service.
    """
    return {
        "provider": ai_service.get_service_name(),
        "configured": ai_service.is_configured(),
    }


@router.get("/models/{model_name}")
async def get_model_info(
    model_name: str, ai_service: AIServiceBase = Depends(get_ai_service_dependency)
) -> dict[str, Any]:
    """
    Get information about a specific model.
    """
    try:
        info = await ai_service.get_model_info(model_name)
        return info
    except Exception as e:
        logger.error(f"Get model info failed for '{model_name}': {e}")
        raise HTTPException(status_code=500, detail=str(e)) from e
