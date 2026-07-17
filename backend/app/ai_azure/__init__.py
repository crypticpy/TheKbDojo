"""
Azure AI Service Implementation for KB Dojo

This module provides Azure OpenAI and Azure AI services integration,
running in parallel with the standard OpenAI implementation.
"""

from .client import get_azure_client, get_azure_openai_client
from .config import AzureConfig, get_azure_config

__all__ = [
    "get_azure_client",
    "get_azure_openai_client",
    "AzureConfig",
    "get_azure_config",
]
