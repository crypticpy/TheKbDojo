"""
AI Service Factory

Factory pattern for selecting the appropriate AI service based on configuration.
"""

import logging
import os

from .azure_service import AzureAIService
from .base import AIServiceBase
from .openai_service import OpenAIService

logger = logging.getLogger(__name__)

# Cache the service instance
_service_instance: AIServiceBase | None = None


def get_ai_service(force_reload: bool = False) -> AIServiceBase:
    """
    Get the configured AI service instance.

    Selection precedence (strict):
      1) If USE_AZURE_AI is explicitly set (truthy/falsey), honor it.
      2) Else if AI_PROVIDER == 'azure' (case-insensitive), use Azure.
      3) Else use OpenAI.

    Note: No implicit Azure selection based on environment presence.
    """
    global _service_instance

    # Determine desired mode on each call to prevent stale cache across env changes
    use_azure = is_azure_mode()
    desired_name = "Azure AI" if use_azure else "OpenAI"

    if _service_instance and not force_reload:
        try:
            current_name = _service_instance.get_service_name()
        except Exception:
            current_name = None
        if current_name != desired_name:
            # Mode changed; reset and reinitialize to avoid provider bleed between tests/env toggles
            reset_service()
        else:
            return _service_instance

    try:
        if use_azure:
            logger.info("Initializing Azure AI service")
            _service_instance = AzureAIService()
        else:
            logger.info("Initializing OpenAI service")
            _service_instance = OpenAIService()

        # Do not raise here; allow endpoint handlers to surface precise errors (e.g., 503 for OpenAI unavailability)
        if not _service_instance.is_configured():
            logger.warning(
                "%s is not fully configured; proceeding to allow endpoint-level handling",
                _service_instance.get_service_name(),
            )

        logger.info(f"Successfully initialized {_service_instance.get_service_name()}")
        return _service_instance

    except Exception as e:
        logger.error(f"Failed to initialize AI service: {e}")
        raise RuntimeError(f"AI service initialization failed: {e!s}") from e


def get_current_service_name() -> str:
    """
    Get the name of the currently configured service ('OpenAI' or 'Azure AI').
    """
    return "Azure AI" if is_azure_mode() else "OpenAI"


def _is_truthy(value: str) -> bool:
    """
    Parse common truthy strings.
    Accepts: '1', 'true', 'yes', 'y', 'on', 't' (case-insensitive).
    """
    return value.strip().lower() in {"1", "true", "yes", "y", "on", "t"}


def is_azure_mode() -> bool:
    """
    Determine if Azure mode is enabled with strict precedence to match tests:
      - If USE_AZURE_AI is explicitly set in the environment, honor it as authoritative.
      - Else if AI_PROVIDER == 'azure' (case-insensitive), Azure mode.
      - Else OpenAI mode.

    Important: Do NOT implicitly switch to Azure based on presence of Azure env vars.
    """
    # 1) Explicit override via USE_AZURE_AI (authoritative if present)
    if "USE_AZURE_AI" in os.environ:
        return _is_truthy(os.getenv("USE_AZURE_AI", ""))

    # 2) AI_PROVIDER explicit selection
    provider = os.getenv("AI_PROVIDER")
    if provider and provider.strip().lower() == "azure":
        return True

    # 3) Default to OpenAI (no implicit env-based Azure detection)
    return False


def reset_service():
    """
    Reset the cached service instance.

    Useful for testing or when configuration changes.
    """
    global _service_instance
    _service_instance = None
    logger.info("AI service instance reset")


# FastAPI dependency
async def get_ai_service_dependency() -> AIServiceBase:
    """
    FastAPI dependency for AI service injection.

    Returns:
        AIServiceBase: Configured AI service

    Raises:
        HTTPException: If service is not available
    """
    from fastapi import HTTPException

    try:
        service = get_ai_service()
        return service
    except RuntimeError as e:
        logger.error(f"AI service dependency failed: {e}")
        raise HTTPException(status_code=503, detail=f"AI service unavailable: {e!s}") from e
