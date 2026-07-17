"""Engine for running AI agents and streaming their output within KBDojo.

Provides high-level APIs to:
- Run an agent with input and get output and research sources.
- Stream agent output for real-time UI updates.

Adheres to OpenAI Agent SDK runner/result/streaming patterns.
"""

import asyncio
import json
import logging
from collections.abc import AsyncIterator, Sequence
from typing import Any

import agents
from agents import Agent, MaxTurnsExceeded, ModelBehaviorError, Runner, RunResult
from agents.stream_events import StreamEvent
from packaging import version
from packaging.version import InvalidVersion
from pydantic import BaseModel, ValidationError

from ..core.concurrency import AGENT_RUN_TIMEOUT_S, agent_slot
from ..models.ai_models import AgentContent, AgentContentFormat, Source, StructuredResearchOutput
from .context import KBDojoContext
from .errors import AgentExecutionError, AgentTimeoutError
from .output_normalizer import normalize_string_output, strip_html_wrappers


# --- Truncation utility for logging large values ---
def truncate_for_log(value: Any, str_limit: int = 1000, list_limit: int = 5) -> str:
    """
    Create a concise log-safe preview of a value.
    - Strings: Truncate to str_limit characters, indicate truncation if needed.
    - Lists/sequences: Show up to list_limit items, note total count if truncated.
    - Dicts: Show JSON-truncated preview.
    - Other types: Convert to str and limit to str_limit chars.
    Args:
        value: Object to preview (str, list, dict, etc).
        str_limit: Maximum characters for string-like values.
        list_limit: Maximum items for sequence previews.
    Returns:
        Stringified preview, suitable for debug/info logging.
    """
    if isinstance(value, str):
        if len(value) > str_limit:
            return f"{value[:str_limit]}... [truncated, {len(value)} chars]"
        return value
    if isinstance(value, Sequence) and not isinstance(value, str | bytes | bytearray):
        display_items = list(value[:list_limit])
        suffix = ""
        if len(value) > list_limit:
            suffix = f" ... [truncated, {len(value)} items]"
        # Truncate each item string-wise for safety
        item_previews = [
            truncate_for_log(item, str_limit=str_limit // 2, list_limit=list_limit)
            for item in display_items
        ]
        return f"[{', '.join(map(str, item_previews))}]{suffix}"
    if isinstance(value, dict):
        try:
            json_str = json.dumps(value)
        except (TypeError, ValueError, RecursionError):
            json_str = str(value)
        if len(json_str) > str_limit:
            return f"{json_str[:str_limit]}... [truncated, {len(json_str)} chars]"
        return json_str
    s = str(value)
    if len(s) > str_limit:
        return f"{s[:str_limit]}... [truncated, {len(s)} chars]"
    return s


# Remove duplicate imports; handled in the main import block above.

logger = logging.getLogger(__name__)

# Version checking for openai-agents SDK
MINIMUM_SDK_VERSION = "0.2.0"
RECOMMENDED_SDK_VERSION = "0.2.8"

# Check SDK version on module load to ensure compatibility
try:
    sdk_version = getattr(agents, "__version__", "unknown")
    if sdk_version != "unknown":
        if version.parse(sdk_version) < version.parse(MINIMUM_SDK_VERSION):
            logger.error(
                f"openai-agents SDK version {sdk_version} is below minimum required "
                f"version {MINIMUM_SDK_VERSION}. Please upgrade: "
                f"pip install --upgrade openai-agents>={RECOMMENDED_SDK_VERSION}"
            )
        elif version.parse(sdk_version) < version.parse(RECOMMENDED_SDK_VERSION):
            logger.warning(
                f"openai-agents SDK version {sdk_version} is below recommended "
                f"version {RECOMMENDED_SDK_VERSION}. Consider upgrading: "
                f"pip install --upgrade openai-agents=={RECOMMENDED_SDK_VERSION}"
            )
        else:
            logger.info(f"openai-agents SDK version {sdk_version} loaded successfully")
except (AttributeError, InvalidVersion) as e:
    logger.warning(f"Could not determine openai-agents SDK version: {e}")

AgentRunOutput = tuple[AgentContent, list[Source] | None]


def _agent_name(agent: Agent) -> str:
    """Best-effort display name for an agent instance."""
    return getattr(agent, "name", repr(agent))


def _classify_openai_failure(e: Exception) -> str:
    """Map a raw SDK/API exception to a user-safe failure message."""
    error_name = type(e).__name__
    error_msg = str(e)

    if "InternalServerError" in error_name or "500" in error_msg:
        sdk_version = getattr(agents, "__version__", "unknown")
        try:
            outdated = sdk_version != "unknown" and version.parse(sdk_version) < version.parse(
                MINIMUM_SDK_VERSION
            )
        except InvalidVersion:
            outdated = False
        if outdated:
            return (
                f"OpenAI API server error. Your openai-agents SDK version ({sdk_version}) "
                f"is outdated. Please upgrade to version {RECOMMENDED_SDK_VERSION} or later."
            )
        return (
            "OpenAI API is currently experiencing issues. This is a temporary server problem. "
            "Please try again in a few moments. "
            "If the issue persists, check https://status.openai.com/ for updates."
        )
    if "APIConnectionError" in error_name or "ConnectionError" in error_name:
        return (
            "Unable to connect to OpenAI API. "
            "Please check your internet connection and try again."
        )
    if "AuthenticationError" in error_name or "401" in error_msg:
        return (
            "OpenAI API authentication failed. "
            "Please check that your API key is valid and has proper permissions."
        )
    if "RateLimitError" in error_name or "429" in error_msg:
        return "OpenAI API rate limit exceeded. Please wait a moment before trying again."
    return (
        f"The AI agent encountered an unexpected issue ({error_name}). "
        "Please try again later. If the problem persists, contact support."
    )


async def run_agent_task(agent: Agent, input_text: str, max_turns: int = 10) -> AgentRunOutput:
    """
    Runs the specified agent with the given input and attempts to extract sources.

    Args:
        agent: The agent instance to run.
        input_text: The user's input or prompt for the agent.
        max_turns: Maximum number of steps the agent can take.

    Returns:
        A tuple containing:
            - The final output content from the agent.
            - A list of Source objects extracted from WebSearchTool usage (can be None).

    Raises:
        AgentExecutionError: If the agent run fails for any reason, carrying a
            user-safe message plus provider/agent/detail fields for logging.
    """
    try:
        context = KBDojoContext()
        async with agent_slot():
            result: RunResult = await asyncio.wait_for(
                Runner.run(
                    agent,
                    input=input_text,
                    context=context,
                    max_turns=max_turns,
                ),
                timeout=AGENT_RUN_TIMEOUT_S,
            )

        # Handle structured research outputs with sources
        if isinstance(result.final_output, StructuredResearchOutput):
            num_sources = len(result.final_output.sources) if result.final_output.sources else 0
            logger.info(
                "Agent '%s' returned StructuredResearchOutput. Content length: %d, "
                "Sources found: %d",
                getattr(agent, "name", repr(agent)),
                len(result.final_output.content),
                num_sources,
            )
            if num_sources > 0:
                try:
                    sources_list = [s.model_dump() for s in result.final_output.sources]
                    sources_preview = truncate_for_log(sources_list, str_limit=1000, list_limit=5)
                    logger.debug(
                        "Sources returned by '%s':\n%s",
                        getattr(agent, "name", repr(agent)),
                        sources_preview,
                    )  # Truncated preview for log
                except (TypeError, ValueError, RecursionError) as e:
                    logger.warning("Error serializing sources for logging: %s", e)

            normalized = normalize_string_output(result.final_output.content)
            if normalized.format != AgentContentFormat.HTML:
                normalized = AgentContent(
                    content=strip_html_wrappers(result.final_output.content),
                    format=AgentContentFormat.HTML,
                    metadata={"normalized_from": str(normalized.format)},
                )

            return normalized, result.final_output.sources

        # [Enhancement] Optional: Validate agent output against StructuredResearchOutput
        # schema if possible. If output looks like a dict, the agent may have meant to
        # return StructuredResearchOutput but failed; attempt validation and log warning.
        if isinstance(result.final_output, dict):
            try:
                # Ensure required fields for StructuredResearchOutput, provide defaults if missing
                sro_kwargs = {
                    "content": result.final_output.get("content", ""),
                    "sources": result.final_output.get("sources", []),
                    **{
                        k: v
                        for k, v in result.final_output.items()
                        if k not in {"content", "sources"}
                    },
                }
                logger.debug(f"Attempting StructuredResearchOutput with: {sro_kwargs!r}")
                validated_out = StructuredResearchOutput(
                    content=sro_kwargs["content"],
                    sources=sro_kwargs["sources"],
                    **{k: v for k, v in sro_kwargs.items() if k not in {"content", "sources"}},
                )
                logger.warning(
                    f"Agent '{getattr(agent, 'name', repr(agent))}' output matched "
                    f"StructuredResearchOutput fields as dict instead of model instance. "
                    "Accepting for compatibility."
                )
                normalized = normalize_string_output(validated_out.content)
                if normalized.format != AgentContentFormat.HTML:
                    normalized = AgentContent(
                        content=strip_html_wrappers(validated_out.content),
                        format=AgentContentFormat.HTML,
                        metadata={"normalized_from": str(normalized.format)},
                    )
                # Continue with string finalization below if validation fails.
            except ValidationError as e:
                logger.warning(
                    f"Agent '{getattr(agent, 'name', repr(agent))}' returned dict output that does NOT match "
                    f"StructuredResearchOutput schema: {e}.\n"
                    f"Output content: {truncate_for_log(result.final_output, str_limit=500, list_limit=3)}"
                )
                # Continue with string finalization below
            else:
                return normalized, validated_out.sources

        # Ensure final_output is always a string, even for other return types
        if result.final_output is None:
            final_output = "Agent finished without explicit output."
        elif isinstance(result.final_output, str):
            final_output = result.final_output
        else:
            try:
                if isinstance(result.final_output, BaseModel):
                    # Use Pydantic V2 serialization for BaseModel instances
                    final_output = result.final_output.model_dump_json()
                else:
                    final_output = json.dumps(result.final_output)
            except TypeError:
                logger.warning(
                    "Could not JSON serialize agent output of type %s. Falling back to str().",
                    type(result.final_output).__name__,
                )
                final_output = str(result.final_output)

        normalized_output = normalize_string_output(final_output)
        logger.info(
            "Agent run completed. Final output length: %d (format=%s)",
            len(normalized_output.content),
            str(normalized_output.format),
        )

    except TimeoutError as e:
        logger.error(
            "Agent '%s' run exceeded its %.0fs ceiling", _agent_name(agent), AGENT_RUN_TIMEOUT_S
        )
        raise AgentTimeoutError(
            f"The AI agent timed out after {int(AGENT_RUN_TIMEOUT_S)} seconds. "
            "Please try again with a simpler or more focused request.",
            provider="openai",
            agent_name=_agent_name(agent),
            detail=f"exceeded AGENT_RUN_TIMEOUT_S={AGENT_RUN_TIMEOUT_S}",
        ) from e
    except MaxTurnsExceeded as e:
        logger.warning("Agent run failed due to max turns exceeded: %s", e)
        raise AgentExecutionError(
            "The AI agent exceeded its maximum number of turns. "
            "Please try again with a simpler or more focused request.",
            provider="openai",
            agent_name=_agent_name(agent),
            detail=str(e),
        ) from e
    except ModelBehaviorError as e:
        logger.exception("Agent run failed due to model behavior error")
        raise AgentExecutionError(
            "The AI agent encountered a model behavior issue. Please try again.",
            provider="openai",
            agent_name=_agent_name(agent),
            detail=str(e),
        ) from e
    except ValidationError as e:
        logger.exception("Agent run failed due to Pydantic validation error")
        raise AgentExecutionError(
            "The AI agent returned data in an unexpected format. Please try again.",
            provider="openai",
            agent_name=_agent_name(agent),
            detail=str(e),
        ) from e
    except Exception as e:
        logger.exception(
            "An unexpected error occurred during agent run: %s: %s", type(e).__name__, e
        )
        raise AgentExecutionError(
            _classify_openai_failure(e),
            provider="openai",
            agent_name=_agent_name(agent),
            detail=f"{type(e).__name__}: {e}",
        ) from e
    else:
        return normalized_output, None


async def stream_agent_task(
    agent: Agent, input_text: str
) -> AsyncIterator[StreamEvent | dict[str, Any]]:
    """
    Runs the specified agent with streaming output.

    Args:
        agent: The agent instance to run.
        input_text: The user's input or prompt for the agent.

    Yields:
        Stream events (semantic delta events) from the agent run.
        Also yields a dict for error reporting: `{"error": "message"}`
        See agents-python docs for event structure.
    """
    try:
        context = KBDojoContext()
        # Runner.run_streamed returns RunResultStreaming directly, not an awaitable
        result_stream = Runner.run_streamed(
            agent,
            input=input_text,
            context=context,
        )
        async for event in result_stream.stream_events():
            yield event
    except MaxTurnsExceeded as e:
        logger.warning("Agent streaming task failed due to max turns exceeded: %s", e)
        yield {"error": f"Agent exceeded maximum turns. Details: {e}"}
    except ModelBehaviorError as e:
        logger.exception("Agent streaming task failed due to model behavior error")
        yield {"error": f"Agent encountered a model behavior issue. Details: {e}"}
    except ValidationError as e:  # Should ideally be caught by the SDK, but good to have.
        logger.exception("Agent streaming task failed due to Pydantic validation error")
        yield {"error": f"Agent encountered a data validation issue during streaming. Details: {e}"}
    except Exception as e:
        logger.exception("An unexpected error occurred during agent streaming task")
        yield {
            "error": (
                "The AI agent encountered an unexpected issue during streaming. "
                "Please try again later."
            ),
            "details": f"{type(e).__name__}: {e}",
        }
