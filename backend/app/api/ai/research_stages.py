# backend/app/api/ai/research_stages.py
"""Individual stages of the deep-research pipeline (WP-3.2).

The planner and search-worker stages used by
``research_jobs.run_deep_research_job``, kept apart from the
orchestration so each file stays focused: this module owns the stage
prompts and per-stage timeouts; the orchestrator owns sequencing,
collection, and synthesis.
"""

import asyncio
import json
import logging

from ...ai.errors import AgentExecutionError, log_agent_failure
from ...models.ai_models import AgentContent, ResearchJobStatus
from ...services import AIServiceBase
from ..common.models import send_job_update

logger = logging.getLogger(__name__)

PLANNER_TIMEOUT_S = 45.0
SEARCH_TIMEOUT_S = 90.0
MAX_PLANNED_QUERIES = 5


async def plan_queries(
    job_id: str,
    query: str,
    ai_service: AIServiceBase,
    context_text: str | None,
    is_troubleshooting: bool,
) -> list[str]:
    """Ask the planner agent for search queries; fall back to the original."""
    if is_troubleshooting:
        await send_job_update(
            job_id, ResearchJobStatus.PLANNING, "Analyzing issue and generating search queries..."
        )
        planner_input = (
            "You are helping troubleshoot a technical issue. "
            "First, analyze the issue description to identify key problems, error messages, "
            "and relevant technologies. "
            f"Then, generate search queries that will help find solutions for: '{query[13:]}' "
            "Generate 3-5 specific search queries focused on the exact issue and its solutions."
        )
        if context_text:
            planner_input += f"\n\nIssue description:\n---\n{context_text}\n---"
    else:
        await send_job_update(job_id, ResearchJobStatus.PLANNING, "Generating search queries...")
        planner_input = f"Generate search queries for the topic: '{query}'"
        if context_text:
            planner_input += f"\n\nConsider this context:\n---\n{context_text}\n---"

    try:
        planned_content, _ = await asyncio.wait_for(
            ai_service.run_agent("query_planner", planner_input), timeout=PLANNER_TIMEOUT_S
        )
    except TimeoutError:
        logger.error("[%s] Query planner timed out", job_id)
        await send_job_update(
            job_id, ResearchJobStatus.PLANNING, "Query planning timed out, using original query"
        )
        return [query]
    except AgentExecutionError as e:
        log_agent_failure(logger, e, job_id=job_id)
        await send_job_update(
            job_id, ResearchJobStatus.PLANNING, "Query planning failed, using original query"
        )
        return [query]

    try:
        planned_queries = json.loads(planned_content.content)
        if not isinstance(planned_queries, list) or not all(
            isinstance(q, str) for q in planned_queries
        ):
            raise ValueError("Planner did not return a list of strings.")
    except (json.JSONDecodeError, ValueError) as e:
        logger.error(
            "[%s] Failed to parse planned queries: %s. Output: %s",
            job_id,
            e,
            planned_content.content,
        )
        await send_job_update(
            job_id, ResearchJobStatus.PLANNING, "Failed to parse query plan, using original query"
        )
        return [query]

    if query not in planned_queries:
        planned_queries.insert(0, query)
    planned_queries = planned_queries[:MAX_PLANNED_QUERIES]
    logger.info("[%s] Planned queries: %s", job_id, planned_queries)
    await send_job_update(
        job_id,
        ResearchJobStatus.PLANNING,
        f"Generated {len(planned_queries)} search queries",
    )
    return planned_queries


async def run_single_search(
    job_id: str,
    query: str,
    index: int,
    total_queries: int,
    ai_service: AIServiceBase,
    is_troubleshooting: bool,
) -> AgentContent:
    """One bounded search-agent pass over one planned query."""
    if is_troubleshooting:
        search_input = (
            f"Perform a detailed web search for solutions to the troubleshooting query: "
            f"'{query}'. Focus specifically on finding practical steps, fixes, and solutions "
            "that resolve the issue. Include code snippets, commands, or configuration changes "
            "when relevant. Structure the output using appropriate HTML tags for readability, "
            "with a clear step-by-step approach. Always include a 'SOURCES:' section at the end "
            "with a markdown list of sources that provide the solutions."
        )
    else:
        search_input = (
            f"Perform a detailed web search for the query: '{query}'. Provide a comprehensive "
            "summary of the findings with specific details, examples, and technical information "
            "when relevant. Structure the output using appropriate HTML tags for readability. "
            "Always include a 'SOURCES:' section at the end with a markdown list of sources."
        )

    logger.info(
        "[%s] Running %s worker %d/%d for query: '%s'",
        job_id,
        "troubleshooting" if is_troubleshooting else "search",
        index + 1,
        total_queries,
        query,
    )
    await send_job_update(
        job_id,
        ResearchJobStatus.SEARCHING,
        f"{'Finding solutions' if is_troubleshooting else 'Searching'} "
        f"{index + 1}/{total_queries}: '{query}'",
    )

    try:
        result_content, _ = await asyncio.wait_for(
            ai_service.run_agent("kb_dojo", search_input, max_turns=6),
            timeout=SEARCH_TIMEOUT_S,
        )
    except TimeoutError as e:
        logger.error("[%s] Search for query '%s' timed out", job_id, query)
        # Raised (not returned) so the gather's return_exceptions=True
        # collects it with the other per-query failures.
        raise AgentExecutionError(
            f"Search for '{query}' timed out after {int(SEARCH_TIMEOUT_S)} seconds.",
            provider=ai_service.get_service_name(),
            agent_name="kb_dojo",
            detail=f"timeout after {int(SEARCH_TIMEOUT_S)}s",
        ) from e
    return result_content
