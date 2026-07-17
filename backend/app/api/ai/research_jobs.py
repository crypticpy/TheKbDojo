# backend/app/api/ai/research_jobs.py
"""Provider-agnostic research job pipelines (WP-3.2).

Ports of the legacy OpenAI-only research tasks (``app/api/research/``)
onto the ``AIServiceBase`` dispatch surface, so both providers run the
same standard and deep pipelines:

- standard: one research agent pass with source extraction.
- deep: query planner → concurrent searches → synthesizer, with
  per-stage progress pushed over the job WebSocket. A leading
  ``"Troubleshoot "`` prefix on the query switches the prompts into
  solution-guide mode (the frontend's troubleshooting flow).

Result payloads keep the legacy shape the frontend consumes:
``{"research_summary": <AgentContent dump>, "sources": [...]}``.
"""

import asyncio
import logging

from ...ai.errors import AgentExecutionError, log_agent_failure
from ...ai.output_normalizer import normalize_string_output
from ...models.ai_models import AgentContent, ContextRef, ResearchJobStatus, Source
from ...services import AIServiceBase
from ..common.context_assembly import assemble_context
from ..common.models import send_job_update
from ..common.utils import parse_sources_from_text
from .research_stages import plan_queries, run_single_search

logger = logging.getLogger(__name__)

SEARCH_PHASE_TIMEOUT_S = 300.0
SYNTHESIS_TIMEOUT_S = 120.0


async def run_standard_research_job(
    job_id: str,
    query: str,
    ai_service: AIServiceBase,
    context_text: str | None = None,
    context_refs: list[ContextRef] | None = None,
) -> None:
    """One research agent pass; sources parsed from the text when absent."""
    # Resolve external context refs before the first agent call. Any failure
    # raises AgentExecutionError, which spawn_job turns into a FAILED job.
    context_text = await assemble_context(context_text, context_refs)
    try:
        await send_job_update(
            job_id, ResearchJobStatus.PLANNING, f"Analyzing query: {query[:50]}..."
        )
        await send_job_update(
            job_id,
            ResearchJobStatus.SEARCHING,
            f"Searching for information about: {query[:50]}...",
        )

        input_text = f"Research the following query: '{query}'"
        if context_text:
            input_text += f"\n\nUse this context if helpful:\n---\n{context_text}\n---"

        try:
            result_content, sources = await ai_service.run_agent("kb_dojo", input_text)
        except AgentExecutionError as e:
            log_agent_failure(logger, e, job_id=job_id)
            await send_job_update(
                job_id, ResearchJobStatus.FAILED, "Research failed", error=e.message
            )
            return

        await send_job_update(
            job_id, ResearchJobStatus.SYNTHESIZING, "Processing research results..."
        )

        research_summary = result_content
        if not sources:
            summary_text, parsed_sources = parse_sources_from_text(result_content.content)
            sources = parsed_sources or []
            if summary_text:
                research_summary = research_summary.model_copy(update={"content": summary_text})
            elif sources:
                research_summary = research_summary.model_copy(
                    update={"content": "Research complete. See sources below."}
                )
            else:
                research_summary = research_summary.model_copy(
                    update={"content": "No research results could be generated."}
                )

        result_data = {
            "research_summary": research_summary.model_dump(),
            "sources": [source.dict() for source in sources] if sources else [],
        }
        logger.info(
            "[%s] Standard research successful. Output length: %d, Sources: %d",
            job_id,
            len(research_summary.content),
            len(sources),
        )
        await send_job_update(
            job_id,
            ResearchJobStatus.COMPLETED,
            "Research complete - results ready",
            result=result_data,
        )
    except Exception as e:
        logger.exception("[%s] Error in standard research task: %s", job_id, e)
        await send_job_update(
            job_id,
            ResearchJobStatus.FAILED,
            f"Research failed: {str(e)!r}",
            error=f"Error in standard research: {str(e)!r}",
        )


async def run_deep_research_job(
    job_id: str,
    query: str,
    ai_service: AIServiceBase,
    context_text: str | None = None,
    context_refs: list[ContextRef] | None = None,
) -> None:
    """Plan queries, search them concurrently, then synthesize one report."""
    is_troubleshooting = query.startswith("Troubleshoot ")
    provider = ai_service.get_service_name()
    logger.info(
        "[%s] Starting %s task for: '%s'",
        job_id,
        "troubleshooting" if is_troubleshooting else "deep research",
        query,
    )

    # Resolve external context refs before the first agent call. Any failure
    # raises AgentExecutionError, which spawn_job turns into a FAILED job.
    context_text = await assemble_context(context_text, context_refs)

    try:
        planned_queries = await plan_queries(
            job_id, query, ai_service, context_text, is_troubleshooting
        )

        await send_job_update(
            job_id,
            ResearchJobStatus.SEARCHING,
            f"Starting {len(planned_queries)} "
            f"{'troubleshooting' if is_troubleshooting else 'search'} tasks...",
        )

        search_tasks = [
            run_single_search(job_id, q, i, len(planned_queries), ai_service, is_troubleshooting)
            for i, q in enumerate(planned_queries)
        ]
        try:
            search_results = await asyncio.wait_for(
                asyncio.gather(*search_tasks, return_exceptions=True),
                timeout=SEARCH_PHASE_TIMEOUT_S,
            )
        except TimeoutError:
            logger.error("[%s] All search tasks timed out", job_id)
            await send_job_update(
                job_id,
                ResearchJobStatus.FAILED,
                "Search phase timed out after 5 minutes",
                error="Deep research timed out: Search phase took too long to complete",
            )
            return

        # Collect results into the synthesizer input incrementally: each
        # result is formatted once and its sources parsed eagerly, so only
        # one combined string (plus small fallbacks) outlives this loop —
        # not per-result copies of the whole corpus (WP-2.7).
        input_parts: list[str] = []
        fallback_sources: list[Source] = []
        raw_preview = ""  # bounded excerpt shown if synthesis times out
        for i, result in enumerate(search_results):
            if isinstance(result, BaseException):
                logger.error(
                    "[%s] Search task for query '%s' failed with exception: %s",
                    job_id,
                    planned_queries[i] if i < len(planned_queries) else "unknown",
                    result,
                )
            elif isinstance(result, AgentContent) and result.content:
                result_str = result.content
                input_parts.append(
                    f"\n\n===== SEARCH RESULT {len(input_parts) + 1} =====\n\n"
                    f"SEARCH QUERY: {planned_queries[i]}\n\n{result_str}"
                )
                try:
                    _, sources_in_result = parse_sources_from_text(result_str)
                    fallback_sources.extend(sources_in_result or [])
                except Exception as parse_err:
                    logger.error(
                        "[%s] Error parsing sources from result %d: %s", job_id, i + 1, parse_err
                    )
                if len(raw_preview) < 2000:
                    separator = "\n" if raw_preview else ""
                    raw_preview += separator + result_str[: 2000 - len(raw_preview)]
        del search_results

        num_results = len(input_parts)
        if not num_results:
            logger.error("[%s] All deep research search tasks failed.", job_id)
            await send_job_update(
                job_id,
                ResearchJobStatus.FAILED,
                "All search tasks failed",
                error="Deep research failed: Could not retrieve results from web search.",
            )
            return

        if is_troubleshooting:
            await send_job_update(
                job_id,
                ResearchJobStatus.SYNTHESIZING,
                f"Creating solution guide from {num_results} search results...",
            )
            synthesis_header = (
                f"You are creating a comprehensive troubleshooting guide for this issue: "
                f"'{query[13:]}'\n\n"
                "YOUR TASK: Create a clear, step-by-step solution guide in HTML format that "
                "solves the problem. Structure the solution with sections like 'Problem "
                "Analysis', 'Solution Steps', and 'Prevention Tips'. Include specific commands, "
                "code snippets, and configurations where applicable. Order the steps logically, "
                "and include alternatives for different possible root causes. Make the solution "
                "guide authoritative, clear, and easy to follow.\n\n"
            )
        else:
            await send_job_update(
                job_id,
                ResearchJobStatus.SYNTHESIZING,
                f"Synthesizing information from {num_results} search results...",
            )
            synthesis_header = (
                f"Synthesize the following search results about: '{query}'\n\n"
                "YOUR TASK: Create a comprehensive, well-structured HTML report combining "
                "these search results.\n\n"
            )

        if context_text:
            input_parts.append(f"\n\nADDITIONAL CONTEXT:\n{context_text}")
        synthesize_input = synthesis_header + "".join(input_parts)
        input_parts.clear()  # release per-result copies; the combined string remains

        logger.info(
            "[%s] Sending %d characters to synthesizer agent", job_id, len(synthesize_input)
        )

        try:
            synthesized_content, _ = await asyncio.wait_for(
                ai_service.run_agent("synthesizer", synthesize_input, max_turns=10),
                timeout=SYNTHESIS_TIMEOUT_S,
            )
            research_summary_text, extracted_sources = parse_sources_from_text(
                synthesized_content.content
            )
            sources = extracted_sources or []
            if not sources:
                logger.warning(
                    "[%s] No sources in synthesized output; falling back to per-search sources",
                    job_id,
                )
                sources = list(fallback_sources)
            if not research_summary_text.strip():
                logger.warning(
                    "[%s] Synthesized result was empty or only contained sources", job_id
                )
                research_summary_text = "Research synthesis failed to produce content."
        except AgentExecutionError as e:
            log_agent_failure(logger, e, job_id=job_id)
            await send_job_update(
                job_id,
                ResearchJobStatus.FAILED,
                "Synthesis failed",
                error=f"Failed to synthesize research results: {e.message}",
            )
            return
        except TimeoutError:
            logger.error("[%s] Synthesizer timed out", job_id)
            research_summary_text = (
                "Research synthesis timed out. Here are the raw search results:\n\n"
                + raw_preview
                + "..."
            )
            sources = list(fallback_sources)

        summary_content = normalize_string_output(research_summary_text)
        result_data = {
            "research_summary": summary_content.model_dump(),
            "sources": [source.dict() for source in sources] if sources else [],
        }
        logger.info(
            "[%s] Deep research successful via %s. Output length: %d, Sources: %d",
            job_id,
            provider,
            len(summary_content.content),
            len(sources),
        )
        await send_job_update(
            job_id,
            ResearchJobStatus.COMPLETED,
            (
                "Troubleshooting complete - solution guide ready"
                if is_troubleshooting
                else "Research complete"
            ),
            result=result_data,
        )

    except Exception as e:
        logger.exception("[%s] Unexpected error in deep research background task: %s", job_id, e)
        await send_job_update(
            job_id,
            ResearchJobStatus.FAILED,
            f"Research failed: {str(e)!s}",
            error=f"Internal server error during research: {str(e)!s}",
        )
