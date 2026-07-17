# backend/app/api/ai/rootcause_stages.py
"""Breakdown and search stages of the root-cause-analysis pipeline (WP-5.2).

Provider-agnostic port of the legacy ``api/agents/rootcause/tasks.py``
phases 1-2: every agent call goes through ``AIServiceBase.run_agent`` so
the same pipeline serves OpenAI and Azure. This module owns the stage
prompts, per-stage timeouts, and the per-query progress bookkeeping;
``rootcause_jobs`` owns sequencing and synthesis.
"""

import asyncio
import json
import logging
import re
import time
from typing import Any

from ...ai.errors import AgentExecutionError, log_agent_failure
from ...models.ai_models import AgentContent, ResearchJobStatus, Source
from ...services import AIServiceBase
from ..common.job_registry import registry
from ..common.models import send_job_update

logger = logging.getLogger(__name__)

BREAKDOWN_TIMEOUT_S = 45.0
SEARCH_TIMEOUT_S = 90.0
MAX_CAUSE_QUERIES = 5

_URL_RE = re.compile(r"https?://\S+")


def record_query_update(
    job_id: str,
    *,
    index: int,
    query: str,
    status: str,
    characters: int | None = None,
) -> dict[str, Any]:
    """Persist one per-query progress entry on the job record.

    The status endpoint returns the accumulated list; the returned dict is
    also broadcast to watching sockets as ``extra_data={"query_update": ...}``.
    """
    update: dict[str, Any] = {
        "index": index,
        "query": query,
        "status": status,
        "characters": characters,
        "timestamp": time.time(),
    }
    record = registry.get(job_id)
    if record is not None:
        updates = list(record.get("query_updates", []))
        updates.append(update)
        registry.update(job_id, query_updates=updates)
    return update


def _strip_code_fences(text: str) -> str:
    """Return the payload of the first fenced block, or the text unchanged."""
    if "```json" in text:
        return text.split("```json")[1].split("```")[0].strip()
    if "```" in text:
        return text.split("```")[1].split("```")[0].strip()
    return text


def _harvest_breakdown_sources(breakdown_data: dict[str, Any]) -> list[Source]:
    """Collect anything source-like the breakdown agent volunteered."""
    candidates: list[Any] = []
    for field in ("sources", "evidence_collected"):
        value = breakdown_data.get(field)
        if isinstance(value, list):
            candidates.extend(value)

    sources: list[Source] = []
    for item in candidates:
        if isinstance(item, dict) and "url" in item and "title" in item:
            sources.append(Source(title=item["title"], url=item["url"]))
        elif isinstance(item, str):
            match = _URL_RE.search(item)
            if match is not None:
                title = item[: match.start()].strip() or item
                sources.append(Source(title=title, url=item[match.start() :]))
    return sources


async def breakdown_issue(
    job_id: str,
    issue_description: str,
    editor_content: str,
    context_text: str | None,
    ai_service: AIServiceBase,
) -> tuple[list[str], list[Source]]:
    """Phase 1: break the issue into targeted search queries.

    Falls back to the raw issue description on any breakdown failure —
    the pipeline degrades, it never dies here.
    """
    await send_job_update(
        job_id,
        ResearchJobStatus.PLANNING,
        "Phase 1/3: Breaking down issue and identifying key components...",
    )

    breakdown_input = (
        "Analyze this technical issue and break it down into two fields:\n"
        "  1. key_components: a JSON array listing distinct subsystems or error sources.\n"
        "  2. search_queries: a JSON array of up to 5 targeted search queries that include "
        "actual error messages or symptoms.\n"
        "Output valid JSON with exactly these fields. Example:\n"
        "{\n"
        '  "key_components": ["PostgreSQL replication", "network latency"],\n'
        '  "search_queries": [\n'
        '    "postgresql replication timeout error during switchover",\n'
        '    "tcp retransmission delay in AWS VPC"\n'
        "  ]\n"
        "}\n\n"
        f"ISSUE DESCRIPTION:\n{issue_description}\n"
    )
    if context_text:
        breakdown_input += f"\nADDITIONAL CONTEXT:\n{context_text}\n"
    breakdown_input += f"\nEDITOR CONTENT (first 1000 chars):\n{editor_content[:1000]}\n"

    try:
        breakdown_result, _ = await asyncio.wait_for(
            ai_service.run_agent("issue_breakdown", breakdown_input),
            timeout=BREAKDOWN_TIMEOUT_S,
        )
    except TimeoutError:
        logger.error("[%s] Issue breakdown timed out", job_id)
        await send_job_update(
            job_id,
            ResearchJobStatus.PLANNING,
            "Phase 1/3: Continuing with original description (timeout)",
        )
        return [issue_description], []
    except AgentExecutionError as e:
        log_agent_failure(logger, e, job_id=job_id)
        await send_job_update(
            job_id,
            ResearchJobStatus.PLANNING,
            "Phase 1/3: Continuing with original description (breakdown failed)",
        )
        return [issue_description], []

    try:
        breakdown_data = json.loads(_strip_code_fences(breakdown_result.content))
    except json.JSONDecodeError:
        logger.error(
            "[%s] Failed to parse breakdown result JSON: %s", job_id, breakdown_result.content
        )
        await send_job_update(
            job_id,
            ResearchJobStatus.PLANNING,
            "Phase 1/3: Continuing with original query - breakdown processing issue",
        )
        return [issue_description], []

    search_queries = breakdown_data.get("search_queries") or [issue_description]
    search_queries = search_queries[:MAX_CAUSE_QUERIES]
    seed_sources = _harvest_breakdown_sources(breakdown_data)

    logger.info("[%s] Generated %d root-cause search queries", job_id, len(search_queries))
    await send_job_update(
        job_id,
        ResearchJobStatus.PLANNING,
        "Phase 1/3: Identified key components and generated "
        f"{len(search_queries)} targeted search queries",
    )
    # Let very fast phase-1 completions stay visible to WS clients.
    await asyncio.sleep(1.0)
    return search_queries, seed_sources


async def run_cause_search(
    job_id: str,
    query: str,
    index: int,
    total_queries: int,
    ai_service: AIServiceBase,
) -> AgentContent:
    """Phase 2 worker: one bounded solution search for one query."""
    update = record_query_update(job_id, index=index, query=query, status="in_progress")
    await send_job_update(
        job_id,
        ResearchJobStatus.SEARCHING,
        f"Phase 2/3: Search {index + 1}/{total_queries} in progress: '{query}'",
        extra_data={"query_update": update},
    )

    search_input = (
        f"Perform a detailed web search to find solutions for this technical issue: '{query}'. "
        "Focus specifically on finding practical steps, fixes, and root causes that resolve "
        "the issue. Include error messages, code snippets, commands, or configuration changes "
        "when relevant. Structure the output using appropriate HTML tags for readability, "
        "with a clear step-by-step approach. Always include a 'SOURCES:' section at the end "
        "with a markdown list of sources that provide the solutions."
    )

    try:
        result_content, _ = await asyncio.wait_for(
            ai_service.run_agent("root_cause", search_input, max_turns=6),
            timeout=SEARCH_TIMEOUT_S,
        )
    except TimeoutError as e:
        logger.error("[%s] Search for query '%s' timed out", job_id, query)
        # Raised (not returned) so the gather's return_exceptions=True
        # collects it with the other per-query failures.
        raise AgentExecutionError(
            f"Search for '{query}' timed out after {int(SEARCH_TIMEOUT_S)} seconds.",
            provider=ai_service.get_service_name(),
            agent_name="root_cause",
            detail=f"timeout after {int(SEARCH_TIMEOUT_S)}s",
        ) from e
    return result_content
