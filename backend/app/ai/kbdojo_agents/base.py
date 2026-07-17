"""
KBDojo Agent Configuration Utilities

This module provides configuration and factory utilities for creating 'KBDojo agents'
intended for use within the KBDojo system. There is no separate KBDojoAgent base
class; instead, a 'KBDojo agent' refers to an OpenAI Agent SDK Agent instance
configured with KBDojo-specific conventions, tools, and context. All agent instances
returned from this module are OpenAI's Agent SDK Agent types, parameterized as needed.
If code requires typing or duck-typing for these 'KBDojo agents', it should do so
via the OpenAI Agent SDK types. This approach ensures full interoperability with
SDK workflows: a KBDojo agent is always a concrete Agent from the SDK.

See corresponding documentation in the ai_module_review and OpenAI Agent SDK docs.
"""

from dataclasses import dataclass, field
from typing import Any

from agents import Agent, ModelSettings, Tool  # external SDK

from ..context import KBDojoContext


@dataclass(slots=True, frozen=True)
class AgentConfig:
    """
    Configuration for constructing a KBDojo agent.

    **Interoperability:** There is no dedicated `KBDojoAgent` class. 'KBDojo agent' refers to an
    OpenAI Agent SDK `Agent` instance configured with KBDojo-specific tools, model settings, context,
    and usage conventions via this configuration object. These agent instances are always
    `Agent` objects from the SDK—they are not subclasses or adapters, and use the SDK's
    type signatures, methods, and behaviors.

    This pattern ensures strict compatibility: KBDojo agents are fully interoperable with
    OpenAI Agent SDK workflows and can be used anywhere an `Agent` is expected.

    Attributes:
        name: The name of the agent.
        instructions: The instructions for the agent (system prompt).
        model: The model identifier to use (e.g., 'gpt-4o', 'o3-mini').
        model_settings: Model tuning parameters (as per SDK).
        tools: List of tool objects (SDK Tool types).
        output_type: Expected type of the agent's output. If None, defaults to str.
    """

    name: str
    """The name of the agent."""
    instructions: str
    """The instructions for the agent (system prompt)."""
    model: str = "gpt-4o"
    """The model identifier to use (e.g., 'gpt-4o', 'o3-mini')."""
    model_settings: ModelSettings = field(default_factory=lambda: ModelSettings(temperature=0.7))
    """Model-specific tuning parameters."""
    tools: list[Tool] = field(default_factory=list)
    """A list of tools the agent can use, conforming to the OpenAI Agent SDK's Tool type."""
    output_type: type[Any] | None = None
    """The expected type of the agent's output. If None, defaults to str."""


def build_agent(cfg: AgentConfig) -> Agent[KBDojoContext]:
    """
    Create a KBDojo agent as an OpenAI Agent SDK Agent instance.

    The returned agent is a concrete instance of the OpenAI Agent SDK's `Agent` type,
    parameterized with the KBDojoContext. There is no subclassing or in-house wrapper class;
    interoperability is complete and direct with the SDK. Use this function to ensure all
    configuration parameters (tools, context, output type, etc.) follow KBDojo conventions.

    Args:
        cfg: The AgentConfig dataclass specifying agent settings.

    Returns:
        Agent[KBDojoContext]: An OpenAI Agent SDK Agent configured for KBDojo.
    """
    return Agent[KBDojoContext](
        name=cfg.name,
        instructions=cfg.instructions,
        model=cfg.model,
        model_settings=cfg.model_settings,
        tools=cfg.tools,
        output_type=cfg.output_type,
    )


__all__ = ["AgentConfig", "build_agent"]
