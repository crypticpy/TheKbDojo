# backend/app/api/ai/rootcause_jobs.py
"""Root-cause-analysis job orchestration (WP-5.2).

Sequences the provider-agnostic pipeline — breakdown → parallel cause
searches → synthesis — and owns job-level status transitions. The stage
prompts and timeouts live in ``rootcause_stages`` / ``rootcause_synthesis``.
"""

import asyncio
import logging

from ...ai.errors import AgentExecutionError, log_agent_failure
from ...models.ai_models import AgentContent, ResearchJobStatus, RootCauseAnalysisRequest
from ...services import AIServiceBase
from ..common.context_assembly import assemble_context
from ..common.models import send_job_update
from .rootcause_stages import breakdown_issue, record_query_update, run_cause_search
from .rootcause_synthesis import synthesize_rootcause

logger = logging.getLogger(__name__)

SEARCH_PHASE_TIMEOUT_S = 300.0


async def _gather_cause_searches(
    job_id: str,
    search_queries: list[str],
    ai_service: AIServiceBase,
) -> list[str]:
    """Phase 2: run every search concurrently and keep the successes."""
    await send_job_update(
        job_id,
        ResearchJobStatus.SEARCHING,
        f"Phase 2/3: Initiating {len(search_queries)} search queries "
        "to find relevant solutions...",
    )

    search_tasks = [
        run_cause_search(job_id, query, i, len(search_queries), ai_service)
        for i, query in enumerate(search_queries)
    ]
    search_results = await asyncio.wait_for(
        asyncio.gather(*search_tasks, return_exceptions=True),
        timeout=SEARCH_PHASE_TIMEOUT_S,
    )

    successful_results: list[str] = []
    for i, result in enumerate(search_results):
        query = search_queries[i]
        if isinstance(result, BaseException):
            logger.error("[%s] Search task for query '%s' failed: %s", job_id, query, result)
            continue
        if not (isinstance(result, AgentContent) and result.content):
            continue

        char_count = len(result.content)
        successful_results.append(f"SEARCH QUERY: {query}\n\n{result.content}")
        update = record_query_update(
            job_id, index=i, query=query, status="completed", characters=char_count
        )
        await send_job_update(
            job_id,
            ResearchJobStatus.SEARCHING,
            f"Phase 2/3: Completed {len(successful_results)}/{len(search_queries)} searches",
            extra_data={"query_update": update},
        )
        logger.info(
            "[%s] Successful search for query '%s': %d characters", job_id, query, char_count
        )
    return successful_results


async def run_rootcause_job(
    job_id: str,
    request: RootCauseAnalysisRequest,
    ai_service: AIServiceBase,
) -> None:
    """Background task: full root-cause analysis with WebSocket updates."""
    logger.info("[%s] Starting %s root cause analysis", job_id, request.analysis_type)
    # Resolve external context refs before the first agent call. Any failure
    # raises AgentExecutionError, which spawn_job turns into a FAILED job.
    context_text = await assemble_context(request.context_text, request.context_refs)
    try:
        search_queries, seed_sources = await breakdown_issue(
            job_id,
            request.issue_description,
            request.editor_content,
            context_text,
            ai_service,
        )

        try:
            successful_results = await _gather_cause_searches(job_id, search_queries, ai_service)
        except TimeoutError:
            logger.error("[%s] Search phase timed out", job_id)
            await send_job_update(
                job_id,
                ResearchJobStatus.FAILED,
                "Search phase timed out after 5 minutes",
                error="Root cause analysis timed out: Search phase took too long to complete",
            )
            return

        if not successful_results:
            logger.error("[%s] All root cause analysis search tasks failed", job_id)
            await send_job_update(
                job_id,
                ResearchJobStatus.FAILED,
                "All search tasks failed",
                error="Root cause analysis failed: Could not retrieve results from web search.",
            )
            return

        try:
            result_data = await synthesize_rootcause(
                job_id,
                request.issue_description,
                request.editor_content,
                context_text,
                successful_results,
                seed_sources,
                ai_service,
            )
        except AgentExecutionError as e:
            log_agent_failure(logger, e, job_id=job_id)
            await send_job_update(
                job_id,
                ResearchJobStatus.FAILED,
                "Analysis synthesis failed",
                error=f"Failed to synthesize analysis results: {e.message}",
            )
            return

        await send_job_update(
            job_id,
            ResearchJobStatus.SYNTHESIZING,
            "Finalizing report with solution recommendations...",
        )
        # Let the final phase stay visible to WS clients before completion.
        await asyncio.sleep(1.5)
        await send_job_update(
            job_id,
            ResearchJobStatus.COMPLETED,
            "Analysis complete - root cause solution guide ready",
            result=result_data,
        )
    except Exception as e:
        logger.exception("[%s] Unexpected error in root cause analysis task: %s", job_id, e)
        await send_job_update(
            job_id,
            ResearchJobStatus.FAILED,
            f"Analysis failed: {e!s}",
            error=f"Internal server error during analysis: {e!s}",
        )
