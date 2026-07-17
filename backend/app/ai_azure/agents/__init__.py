"""
Azure AI Agents Module

Provides Azure-specific agent implementations.
"""

from .base import AzureAgentConfig, create_azure_agent
from .registry import get_azure_agent, list_azure_agents, register_azure_agent

__all__ = [
    "AzureAgentConfig",
    "create_azure_agent",
    "get_azure_agent",
    "list_azure_agents",
    "register_azure_agent",
]
