"""
Azure AI Agent Engine

Provides execution engine for Azure AI agents built on the Responses API,
handling generation, streaming, and tool calls (Bing grounding).
"""

import asyncio
import json
import logging
from collections.abc import AsyncIterator
from dataclasses import dataclass
from typing import Any

from openai import AsyncOpenAI

from ..ai.agent_prompts import (
    AGENT_MODEL_MAP,
    AGENT_SPECS,
    AZURE_SEARCH_TOOL,
    agent_instructions,
)
from ..ai.errors import AgentExecutionError, AgentTimeoutError
from ..ai.output_normalizer import (
    detect_content_format,
    normalize_string_output,
    strip_html_wrappers,
)
from ..core.concurrency import AGENT_RUN_TIMEOUT_S, agent_slot
from ..models.ai_models import AgentContent, AgentContentFormat, Source
from .client import get_azure_responses_client
from .config import get_azure_config, get_deployment_name, is_reasoning_model
from .context import AzureAIContext

logger = logging.getLogger(__name__)


@dataclass
class AzureAgentResult:
    """Result from Azure agent execution."""

    output: AgentContent
    sources: list[Source] | None = None
    metadata: dict[str, Any] | None = None
    context: AzureAIContext | None = None


async def run_azure_agent(
    agent_name: str,
    input_text: str,
    context: AzureAIContext | None = None,
    max_tokens: int | None = None,
    temperature: float | None = None,
) -> tuple[AgentContent, list[Source] | None]:
    """
    Run an Azure AI agent with the given input.

    Args:
        agent_name: Name of the agent to run
        input_text: Input text for the agent
        context: Optional Azure context
        max_tokens: Override for the agent's catalog token budget
        temperature: Override for the agent's catalog temperature

    Returns:
        Tuple of (output text, optional sources list)
    """

    if not context:
        context = AzureAIContext()

    try:
        config = get_azure_config()
        client = get_azure_responses_client(config)

        # Determine deployment based on agent requirements
        deployment = _get_agent_deployment(agent_name, config)
        context.deployment_name = deployment

        # Get agent configuration; explicit overrides win over catalog params
        system_prompt, agent_config = _get_agent_config(agent_name)
        if max_tokens is None:
            max_tokens = agent_config.get("max_tokens", 3000)
        if temperature is None:
            temperature = agent_config.get("temperature", 0.7)

        # Add grounding instructions if needed
        if context.use_bing_grounding or agent_config.get("use_search", False):
            system_prompt += "\n\nYou have access to current web information through Bing Search. Use it when needed for factual accuracy."

        request_kwargs: dict[str, Any] = {
            "model": deployment,
            "instructions": system_prompt,
            "input": input_text,
            "max_output_tokens": max_tokens,
        }
        if not is_reasoning_model(deployment):
            request_kwargs["temperature"] = temperature
        if agent_config.get("tools"):
            request_kwargs["tools"] = _get_azure_tools(agent_config["tools"])
        if agent_config.get("json_output"):
            request_kwargs["text"] = {"format": {"type": "json_object"}}
            request_kwargs["instructions"] += "\n\nRespond with a single valid JSON object."

        async def _execute() -> tuple[Any, bool]:
            """Run the request plus any tool-call turns; returns (response, grounding_ok)."""
            response = await client.responses.create(**request_kwargs)
            _record_usage(response, context)

            # Handle tool calls if present
            grounding_available = True
            function_calls = [
                item for item in response.output if getattr(item, "type", None) == "function_call"
            ]
            if function_calls:
                response, additional_sources, grounding_available = await _handle_tool_calls(
                    client,
                    deployment,
                    response,
                    function_calls,
                    context,
                    max_tokens=max_tokens,
                    temperature=temperature,
                )
                _record_usage(response, context)
                if additional_sources:
                    context.sources.extend(additional_sources)
            return response, grounding_available

        # One slot and one timeout ceiling cover the whole run,
        # including any tool-call turns.
        async with agent_slot():
            response, grounding_ok = await asyncio.wait_for(_execute(), timeout=AGENT_RUN_TIMEOUT_S)
        grounding_unavailable = not grounding_ok

        output_text = response.output_text or ""

        parsed_json: Any | None = None

        # Parse structured output if expected
        if agent_config.get("json_output"):
            try:
                parsed_output = json.loads(output_text)
                if isinstance(parsed_output, dict):
                    # Extract sources if present in JSON
                    if "sources" in parsed_output:
                        raw_sources = parsed_output["sources"]
                        sources_dicts: list[dict[str, Any]] = []
                        for src in raw_sources:
                            if isinstance(src, Source):
                                sources_dicts.append(src.model_dump())
                            elif isinstance(src, dict):
                                # Normalize keys and keep only expected fields
                                item: dict[str, Any] = {
                                    "title": src.get("title", ""),
                                    "url": src.get("url", ""),
                                }
                                if "snippet" in src and src.get("snippet") is not None:
                                    item["snippet"] = src.get("snippet", "")
                                sources_dicts.append(item)
                        context.sources.extend(sources_dicts)

                    # Return main content
                    if "content" in parsed_output:
                        output_text = parsed_output["content"]
                    parsed_json = parsed_output
                else:
                    parsed_json = parsed_output
            except json.JSONDecodeError:
                logger.warning("Failed to parse JSON output from agent %s", agent_name)

        # Convert context sources to Source objects
        sources = None
        if context.sources:
            sources = [
                Source(
                    title=src.get("title", ""),
                    url=src.get("url", ""),
                )
                for src in context.sources
            ]

        # Normalize output and attach metadata or convert to HTML if requested
        content_format = detect_content_format(output_text)
        normalized_output = normalize_string_output(output_text)
        if parsed_json is not None:
            combined_metadata = {"raw_json": parsed_json}
            if normalized_output.metadata:
                combined_metadata.update(normalized_output.metadata)
            normalized_output = normalized_output.model_copy(update={"metadata": combined_metadata})
        elif agent_config.get("json_output") and content_format != AgentContentFormat.HTML:
            normalized_output = normalized_output.model_copy(
                update={
                    "metadata": {
                        **(normalized_output.metadata or {}),
                        "normalized_from": str(content_format),
                    },
                    "format": AgentContentFormat.HTML,
                    "content": strip_html_wrappers(output_text),
                }
            )

        if grounding_unavailable:
            normalized_output = normalized_output.model_copy(
                update={
                    "metadata": {**(normalized_output.metadata or {}), "grounding": "unavailable"}
                }
            )

        logger.info(
            "Azure agent '%s' completed. Output length: %d, Sources: %d, Tokens: %d, Cost: $%.4f",
            agent_name,
            len(normalized_output.content),
            len(sources) if sources else 0,
            context.total_tokens,
            context.estimated_cost,
        )

        return normalized_output, sources

    except TimeoutError as e:
        logger.error(
            "Azure agent '%s' run exceeded its %.0fs ceiling", agent_name, AGENT_RUN_TIMEOUT_S
        )
        raise AgentTimeoutError(
            f"The AI agent timed out after {int(AGENT_RUN_TIMEOUT_S)} seconds. "
            "Please try again with a simpler or more focused request.",
            provider="azure",
            agent_name=agent_name,
            detail=f"exceeded AGENT_RUN_TIMEOUT_S={AGENT_RUN_TIMEOUT_S}",
        ) from e
    except Exception as e:
        logger.exception("Azure agent execution failed for '%s'", agent_name)
        raise AgentExecutionError(
            _classify_azure_failure(agent_name, e),
            provider="azure",
            agent_name=agent_name,
            detail=f"{type(e).__name__}: {e}",
        ) from e


def _classify_azure_failure(agent_name: str, e: Exception) -> str:
    """Map a raw Azure/OpenAI SDK exception to a user-safe failure message."""
    error_text = str(e)
    if "DeploymentNotFound" in error_text:
        return (
            f"Azure deployment not found for agent '{agent_name}'. "
            "Please check Azure portal configuration."
        )
    if "AuthenticationFailed" in error_text:
        return "Azure authentication failed. Please check credentials."
    if "QuotaExceeded" in error_text:
        return "Azure quota exceeded. Please check your subscription limits."
    return "The Azure AI service could not complete the request. Please try again."


async def stream_azure_agent(
    agent_name: str,
    input_text: str,
    context: AzureAIContext | None = None,
) -> AsyncIterator[dict[str, Any]]:
    """
    Stream responses from an Azure AI agent.

    Args:
        agent_name: Name of the agent
        input_text: Input text
        context: Optional Azure context

    Yields:
        Stream events with content and metadata
    """

    if not context:
        context = AzureAIContext()

    try:
        config = get_azure_config()
        client = get_azure_responses_client(config)

        deployment = _get_agent_deployment(agent_name, config)
        system_prompt, agent_config = _get_agent_config(agent_name)

        request_kwargs: dict[str, Any] = {
            "model": deployment,
            "instructions": system_prompt,
            "input": input_text,
            "max_output_tokens": agent_config.get("max_tokens", 3000),
            "stream": True,
        }
        if not is_reasoning_model(deployment):
            request_kwargs["temperature"] = agent_config.get("temperature", 0.7)

        stream = await client.responses.create(**request_kwargs)

        # Stream output text deltas
        full_content = ""
        async for event in stream:
            if event.type == "response.output_text.delta" and event.delta:
                full_content += event.delta

                yield {"type": "content", "content": event.delta, "agent": agent_name}

        # Final event with metadata
        yield {
            "type": "complete",
            "agent": agent_name,
            "total_length": len(full_content),
            "context": context.to_dict(),
        }

    except Exception as e:
        logger.error(f"Azure agent streaming failed for '{agent_name}': {e}")
        yield {"type": "error", "error": str(e), "agent": agent_name}


# Azure execution flags per agent, layered onto the shared catalog: which
# agents get the Bing grounding tool and which must emit a JSON object.
# (query_planner emits a bare JSON list per its prompt, so it must NOT use
# the json_object response format.)
_AGENT_EXECUTION_FLAGS: dict[str, dict[str, Any]] = {
    "kb_it": {"json_output": True, "use_search": True, "tools": ["bing_search"]},
    "standard_research": {"use_search": True, "tools": ["bing_search"]},
    "root_cause": {"json_output": True, "use_search": True, "tools": ["bing_search"]},
    "issue_breakdown": {"json_output": True},
}


def _get_agent_deployment(agent_name: str, config: Any) -> str:
    """Map an agent's logical model (shared catalog) to its Azure deployment."""
    model = AGENT_MODEL_MAP.get(agent_name, "gpt-4o")
    return get_deployment_name(model, config)


def _get_agent_config(agent_name: str) -> tuple[str, dict[str, Any]]:
    """Resolve (system prompt, execution config) from the shared agent catalog.

    The prompt is the canonical instruction text with the Bing grounding
    wording substituted; temperature/max_tokens come from the same catalog
    the OpenAI agent modules use, so both providers run identical agents.
    """
    spec = AGENT_SPECS.get(agent_name)
    if spec is None:
        return (
            f"You are a helpful AI assistant specialized in {agent_name} tasks.",
            {"temperature": 0.7, "max_tokens": 2000},
        )
    return agent_instructions(agent_name, search_tool=AZURE_SEARCH_TOOL), {
        "temperature": spec.temperature,
        "max_tokens": spec.max_tokens or 3000,
        **_AGENT_EXECUTION_FLAGS.get(agent_name, {}),
    }


def _get_azure_tools(tool_names: list[str]) -> list[dict[str, Any]]:
    """
    Get tool definitions for function calling in Responses API format
    (flat structure — name/description/parameters at the top level).

    Args:
        tool_names: List of tool names

    Returns:
        List of tool definitions
    """
    tools = []

    if "bing_search" in tool_names:
        tools.append(
            {
                "type": "function",
                "name": "bing_search",
                "description": "Search the web using Bing for current information",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "query": {"type": "string", "description": "The search query"},
                        "count": {
                            "type": "integer",
                            "description": "Number of results to return",
                            "default": 5,
                        },
                    },
                    "required": ["query"],
                },
            }
        )

    return tools


def _record_usage(response: Any, context: AzureAIContext) -> None:
    """Record Responses API token usage on the context."""
    usage = getattr(response, "usage", None)
    if usage is not None:
        context.update_token_usage(
            prompt_tokens=getattr(usage, "input_tokens", 0) or 0,
            completion_tokens=getattr(usage, "output_tokens", 0) or 0,
        )


async def _handle_tool_calls(
    client: AsyncOpenAI,
    deployment: str,
    response: Any,
    function_calls: list[Any],
    context: AzureAIContext,
    max_tokens: int = 3000,
    temperature: float = 0.7,
) -> tuple[Any, list[dict[str, Any]], bool]:
    """
    Execute function calls from a Responses API response and get the final answer.

    Tool results are returned as ``function_call_output`` items chained to the
    prior response via ``previous_response_id``.

    Args:
        client: Async Responses API client
        deployment: Deployment name
        response: The response containing function calls
        function_calls: The function_call output items from the response
        context: Azure context

    Returns:
        Tuple of (final response, additional sources, grounding availability).
        Sources are never fabricated: when search is unconfigured or fails,
        the tool output tells the model so and grounding is reported as
        unavailable.
    """
    sources = []
    tool_outputs: list[dict[str, Any]] = []
    grounding_available = True

    # Lazy import to avoid circular deps and keep optional when key is unset
    search_tool: Any | None = None
    try:
        from .tools.bing_search import bing_search_tool, get_bing_search_tool

        if get_bing_search_tool().is_configured:
            search_tool = bing_search_tool
        else:
            grounding_available = False
    except Exception:
        grounding_available = False

    for call in function_calls:
        if call.name != "bing_search":
            continue
        function_args = json.loads(call.arguments)
        query = function_args.get("query", "")
        count = function_args.get("count", 5)
        tool_results: list[dict[str, Any]] = []
        if search_tool is not None:
            try:
                tool_results = await search_tool(query=query, count=count)
            except Exception as e:
                logger.warning("Bing search tool error: %s; grounding unavailable", e)
                grounding_available = False

        sources.extend(tool_results)

        output_payload: dict[str, Any] = {"results": tool_results, "query": query}
        if not grounding_available:
            output_payload["status"] = "search_unavailable"
            output_payload["message"] = (
                "Web search is unavailable. Answer from your own knowledge and "
                "state clearly that sources could not be verified."
            )
        elif not tool_results:
            output_payload["status"] = "no_results"

        tool_outputs.append(
            {
                "type": "function_call_output",
                "call_id": call.call_id,
                "output": json.dumps(output_payload),
            }
        )

    # Continue the conversation with tool results chained to the prior response
    final_kwargs: dict[str, Any] = {
        "model": deployment,
        "previous_response_id": response.id,
        "input": tool_outputs,
        "max_output_tokens": max_tokens,
    }
    if not is_reasoning_model(deployment):
        final_kwargs["temperature"] = temperature

    final_response = await client.responses.create(**final_kwargs)
    return final_response, sources, grounding_available
