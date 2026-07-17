import logging

from agents import function_tool

from ...models.ai_models import Source, StructuredResearchOutput
from ..engine import run_agent_task
from ..errors import AgentExecutionError
from ..kbdojo_agents.standard_research_agent import agent as standard_research_agent
from ..output_normalizer import normalize_string_output

logger = logging.getLogger(__name__)


@function_tool
async def analyze_logs(log_text: str) -> str:
    """
    Analyzes the provided log text for common error patterns or summaries.

    Args:
        log_text: The raw text content of the logs to be analyzed.

    Returns:
        A string summarizing the findings or indicating if errors were found.
    """
    logger.info("Tool 'analyze_logs' invoked.")
    error_count = log_text.upper().count("ERROR")
    warning_count = log_text.upper().count("WARNING")

    if error_count > 0 and warning_count > 0:
        return f"Analysis complete: Found {error_count} error(s) and {warning_count} warning(s)."
    elif error_count > 0:
        return f"Analysis complete: Found {error_count} error(s)."
    elif warning_count > 0:
        return f"Analysis complete: Found {warning_count} warning(s)."
    else:
        return "Analysis complete: No significant errors or warnings detected."


async def _advanced_web_search_impl(query: str) -> StructuredResearchOutput:
    """Shared implementation for advanced web search logic."""
    logger.info("Tool 'advanced_web_search' invoked with query: %s", query)

    try:
        input_text = f"Research the following query: '{query}'"
        result_content, sources = await run_agent_task(standard_research_agent, input_text)

        normalized = normalize_string_output(result_content.content)
        sanitized_html = (
            normalized.content
            if normalized.format.value == "html"
            else f"<p>{normalized.content}</p>"
        )

        content = f"<h2>Research on {query}</h2>{sanitized_html}"
        srcs: list[Source] = sources or []
        return StructuredResearchOutput(content=content, sources=srcs)
    except AgentExecutionError as e:
        logger.error("advanced_web_search agent run failed: %s", e.detail)
        error_content = f"<h2>Research Error</h2><p>{e.message}</p>"
        return StructuredResearchOutput(content=error_content, sources=[])
    except Exception as e:
        logger.exception("Error in advanced_web_search tool: %s", e)
        error_content = f"<h2>Research Error</h2><p>An error occurred while researching: {e!s}</p>"
        return StructuredResearchOutput(content=error_content, sources=[])


@function_tool
async def advanced_web_search(query: str) -> StructuredResearchOutput:
    """Tool wrapper that exposes advanced web search to the agent runtime."""

    return await _advanced_web_search_impl(query)


async def run_advanced_web_search(query: str) -> StructuredResearchOutput:
    """Convenience helper for direct coroutine usage outside of the tool runtime."""

    return await _advanced_web_search_impl(query)


__all__ = ["advanced_web_search", "analyze_logs", "run_advanced_web_search"]
