"""
Service Abstraction Layer for AI Services

Provides a unified interface for switching between OpenAI and Azure AI services.
"""

from .ai_service_factory import (
    get_ai_service,
    get_ai_service_dependency,
    get_current_service_name,
    is_azure_mode,
    reset_service,
)
from .base import AIServiceBase

__all__ = [
    "get_ai_service",
    "get_ai_service_dependency",
    "get_current_service_name",
    "is_azure_mode",
    "reset_service",
    "AIServiceBase",
]
