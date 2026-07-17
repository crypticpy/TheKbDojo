"""
Exposes AI agent tools for content generation, analysis, and formatting.

This package provides a collection of functions designed to be used as tools
by OpenAI agents within the KBDojo application. Tools are organized into
submodules (e.g., content_tools, analysis_tools) and re-exported here
for convenient access.

Only items listed in `__all__` are considered part of the public API.
Ensure individual tools are correctly decorated or constructed for
compatibility with the OpenAI Agent SDK (e.g., using `@function_tool`).
"""

from .analysis_tools import (
    advanced_web_search,
    analyze_logs,
)
from .content_tools import (
    add_kb_note,
    add_kb_notice,
    add_kb_warning,
    format_as_table,
    format_code_block,
    generate_code_command,
    generate_faqs,
    generate_section,
)

__all__ = [
    "add_kb_note",
    "add_kb_notice",
    "add_kb_warning",
    "advanced_web_search",
    "analyze_logs",
    "format_as_table",
    "format_code_block",
    "generate_code_command",
    "generate_faqs",
    "generate_section",
]
