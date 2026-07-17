"""Defines the KBDojoAgent, a general-purpose knowledge base assistant."""

from agents import ModelSettings

from ..agent_prompts import AGENT_SPECS, agent_instructions
from ..tools import (
    add_kb_note,
    add_kb_notice,
    add_kb_warning,
    advanced_web_search,
    analyze_logs,
    format_as_table,
    format_code_block,
    generate_code_command,
    generate_faqs,
    generate_section,
)
from .base import AgentConfig, build_agent
from .registry import register_agent_builder

_SPEC = AGENT_SPECS["kb_dojo"]

instructions = agent_instructions("kb_dojo")

agent_model_settings = ModelSettings(temperature=_SPEC.temperature)

config = AgentConfig(
    name="KBDojoAgent",
    instructions=instructions,
    model="gpt-4o",
    model_settings=agent_model_settings,
    tools=[
        advanced_web_search,
        analyze_logs,
        add_kb_note,
        add_kb_warning,
        add_kb_notice,
        format_as_table,
        format_code_block,
        generate_code_command,
        generate_faqs,
        generate_section,
    ],
    output_type=str,  # Explicitly set output type to string (HTML)
)


@register_agent_builder("KBDojoAgent")
@register_agent_builder("kb_dojo")
def build_kb_dojo_agent():
    """
    Builder for the KBDojoAgent. Returns a new instance when called.
    """
    return build_agent(config)


__all__ = ["build_kb_dojo_agent"]
