# backend/app/api/ai/rootcause_synthesis.py
"""Synthesis stage of the root-cause-analysis pipeline (WP-5.2).

Turns the phase-2 search results into the structured result the frontend
renders: an analysis summary, a list of possible causes, solution steps,
and the deduplicated sources gathered across every phase. Parsing prefers
the agent's structured-JSON output and falls back to HTML section
extraction — the shapes the legacy pipeline produced.
"""

import asyncio
import json
import logging
import re

from ...ai.output_normalizer import normalize_string_output
from ...models.ai_models import ResearchJobStatus, Source
from ...services import AIServiceBase
from ..common.models import send_job_update
from ..common.utils import parse_sources_from_text

logger = logging.getLogger(__name__)

SYNTHESIS_TIMEOUT_S = 120.0

_REQUIRED_JSON_FIELDS = ("analysis_summary", "possible_causes", "solution_steps", "sources")
_ROOT_CAUSES_SECTION_RE = re.compile(
    r"<h\d[^>]*>.*Root Causes.*</h\d>(.*?)(?=<h\d|$)", re.DOTALL | re.IGNORECASE
)
_SOLUTION_SECTION_RE = re.compile(
    r"<h\d[^>]*>.*Solution.*</h\d>(.*?)(?=<h\d|$)", re.DOTALL | re.IGNORECASE
)
_LIST_ITEM_RE = re.compile(r"<li[^>]*>(.*?)</li>", re.DOTALL)
_PARAGRAPH_RE = re.compile(r"<p[^>]*>(.*?)</p>", re.DOTALL)


def _coerce_source(item: object) -> Source:
    if isinstance(item, Source):
        return item
    if isinstance(item, dict) and "url" in item and "title" in item:
        return Source(title=item.get("title", ""), url=item.get("url", ""))
    return Source(title=str(item), url=str(item))


def _parse_structured_result(
    result_str: str,
) -> tuple[str, list[str], str, list[Source]]:
    """Parse the synthesis output.

    Prefers the agent's structured JSON (all four required fields present);
    otherwise strips a SOURCES section from the text and extracts causes and
    solution steps from the HTML.
    """
    try:
        json_result = json.loads(result_str)
        if isinstance(json_result, dict) and all(k in json_result for k in _REQUIRED_JSON_FIELDS):
            return (
                json_result.get("analysis_summary", result_str),
                json_result.get("possible_causes", []),
                json_result.get("solution_steps", ""),
                [_coerce_source(s) for s in json_result.get("sources", [])],
            )
    except json.JSONDecodeError:
        pass

    analysis_summary, extracted_sources = parse_sources_from_text(result_str)
    possible_causes, solution_steps = _extract_sections(analysis_summary)
    return analysis_summary, possible_causes, solution_steps, extracted_sources or []


def _extract_sections(analysis_summary: str) -> tuple[list[str], str]:
    """Pull possible causes and solution steps out of the summary HTML."""
    possible_causes: list[str] = []
    solution_steps = ""

    causes_match = _ROOT_CAUSES_SECTION_RE.search(analysis_summary)
    if causes_match:
        section = causes_match[1]
        items = _LIST_ITEM_RE.findall(section) or _PARAGRAPH_RE.findall(section)
        possible_causes = [item.strip() for item in items]

    if not possible_causes:
        items = _LIST_ITEM_RE.findall(analysis_summary)
        possible_causes = [item.strip() for item in items[:5]]

    if not possible_causes:
        possible_causes = ["Root cause extracted from analysis"]

    solution_match = _SOLUTION_SECTION_RE.search(analysis_summary)
    if solution_match:
        solution_steps = f"<h3>Solution Steps</h3>{solution_match[1].strip()}"
    elif causes_match:
        solution_steps = analysis_summary[causes_match.end() :].strip()

    if not solution_steps:
        solution_steps = "<p>See analysis summary for detailed information.</p>"

    return possible_causes, solution_steps


def _aggregate_sources(
    synthesis_sources: list[Source],
    search_results: list[str],
    seed_sources: list[Source],
) -> list[Source]:
    """Merge sources from every phase and deduplicate by URL."""
    merged = list(synthesis_sources)
    for result_text in search_results:
        _, extracted = parse_sources_from_text(result_text)
        if extracted:
            merged.extend(extracted)
    merged.extend(seed_sources)

    seen_urls: set[str] = set()
    unique: list[Source] = []
    for src in merged:
        source = _coerce_source(src)
        if source.url and source.url not in seen_urls:
            unique.append(source)
            seen_urls.add(source.url)
    return unique


async def synthesize_rootcause(
    job_id: str,
    issue_description: str,
    editor_content: str,
    context_text: str | None,
    search_results: list[str],
    seed_sources: list[Source],
    ai_service: AIServiceBase,
) -> dict:
    """Phase 3: synthesize the search results into the final result payload.

    Raises AgentExecutionError when the synthesis agent itself fails; a
    synthesis timeout degrades to a raw-findings summary instead.
    """
    await send_job_update(
        job_id,
        ResearchJobStatus.SYNTHESIZING,
        f"Phase 3/3: Beginning analysis of {len(search_results)} search results "
        "to determine root causes...",
    )

    formatted_results = [
        f"\n\n===== SEARCH RESULT {i + 1} =====\n\n{result_text}"
        for i, result_text in enumerate(search_results)
    ]

    synthesis_input = (
        f"You are analyzing this technical issue: '{issue_description}'\n\n"
        "YOUR TASK: Create a comprehensive root cause analysis with a clear, step-by-step "
        "solution guide. Structure your analysis with sections like 'Problem Analysis', "
        "'Root Causes', 'Solution Steps', and 'Prevention Tips'. Include specific commands, "
        "code snippets, and configurations where applicable. Order the steps logically, and "
        "include alternatives for different possible root causes.\n\n"
    )
    if editor_content:
        synthesis_input += f"EDITOR CONTEXT:\n{editor_content[:1000]}...\n\n"
    if context_text:
        synthesis_input += f"ADDITIONAL CONTEXT:\n{context_text}\n\n"
    synthesis_input += "".join(formatted_results)

    await send_job_update(
        job_id,
        ResearchJobStatus.SYNTHESIZING,
        "Phase 3/3: Analyzing evidence and determining most likely root causes...",
    )

    try:
        result_content, _ = await asyncio.wait_for(
            ai_service.run_agent("root_cause", synthesis_input, max_turns=10),
            timeout=SYNTHESIS_TIMEOUT_S,
        )
    except TimeoutError:
        logger.error("[%s] Root cause synthesis timed out", job_id)
        analysis_summary = (
            "<h2>Root Cause Analysis</h2><p>Analysis synthesis timed out. "
            "Here is a summary of the raw findings:</p>"
        )
        possible_causes = ["Analysis timed out - see raw results"]
        solution_steps = "<h3>Raw Search Results</h3>" + "\n".join(search_results)[:2000] + "..."
        synthesis_sources: list[Source] = []
    else:
        await send_job_update(
            job_id,
            ResearchJobStatus.SYNTHESIZING,
            "Phase 3/3: Formulating solution steps based on identified root causes...",
        )
        analysis_summary, possible_causes, solution_steps, synthesis_sources = (
            _parse_structured_result(result_content.content)
        )

    sources = _aggregate_sources(synthesis_sources, search_results, seed_sources)
    if sources:
        logger.info(
            "[%s] Aggregated and deduplicated %d total sources across all analysis phases",
            job_id,
            len(sources),
        )

    analysis_content = normalize_string_output(
        analysis_summary or "Analysis summary not available."
    )
    solution_content = normalize_string_output(
        solution_steps or "<p>Solution steps not available.</p>"
    )

    result_data = {
        "analysis_summary": analysis_content.model_dump(),
        "possible_causes": possible_causes or ["Possible causes not determined."],
        "solution_steps": solution_content.model_dump(),
        "sources": [source.dict() for source in sources],
    }
    logger.info(
        "[%s] Root cause synthesis done. Summary length: %d, Causes: %d, Sources: %d",
        job_id,
        len(analysis_content.content),
        len(result_data["possible_causes"]),
        len(sources),
    )
    return result_data
