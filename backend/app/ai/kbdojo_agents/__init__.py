"""
The kbdojo_agents package contains the standardized agent abstractions, configuration patterns,
and construction utilities specific to the KBDojo system.

KBDojo agents, such as those created using AgentConfig and build_agent, are structured wrappers
around the OpenAI Agent SDK and its Agent class. This package provides:
  - Strongly-typed, documentable configuration dataclasses for specifying agent setup.
  - Factory functions that inject KBDojo-specific context and enforce project conventions when
    instantiating agents.
  - A central extension point for future KBDojo-side customization of agent logic, context, or integrations.

By design, kbdojo_agents ensures all agent instantiation across the platform is consistent and
contextualized for KBDojo workflows. While the underlying logic leverages the OpenAI SDK,
direct use of raw SDK agents is discouraged—developers should always use these abstractions
to ensure forward compatibility and maintainability within the KBDojo codebase.
"""

from .base import AgentConfig, build_agent
from .registry import get_agent, list_agents

__all__ = ["AgentConfig", "build_agent", "get_agent", "list_agents"]
