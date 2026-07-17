# backend/app/api/ai/parity.py
"""Legacy-path parity endpoints for the smart AI router (WP-3.1).

The frontend calls a fixed set of paths (checked in at
``tests/test_route_parity.py``); the smart router historically served
only its own newer names, so Azure mode dropped most of them. This
module adds the exact legacy paths:

- pure aliases re-register the smart router's own handlers under the
  legacy names,
- the rest are provider-agnostic implementations that dispatch through
  the AI service factory and run jobs on the WP-2.1 registry
  primitives, mirroring the legacy job/result shapes the frontend
  consumes.
"""

import logging
import time
import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, WebSocket

from ...ai.errors import AgentExecutionError, log_agent_failure
from ...models.ai_models import (
    AgentActionRequest,
    AgentActionResponse,
    AnalyzeLogRequest,
    AnalyzeLogResponse,
    DualImproveRequest,
    ImproveRequest,
    ResearchJobResponse,
    ResearchJobStatus,
    ResearchJobStatusResponse,
    ResearchRequest,
)
from ...services import AIServiceBase, get_ai_service_dependency
from ..common.job_registry import input_preview, spawn_job
from ..common.models import research_jobs, send_job_update
from ..common.ws import job_watch_socket
from .agent_actions import build_review_prompt, create_prompt_for_action, format_agent_result
from .jobs import get_kb_it_status, get_research_job_status
from .research_jobs import run_deep_research_job, run_standard_research_job
from .websockets import research_job_websocket

logger = logging.getLogger(__name__)

router = APIRouter()

# --- Pure aliases: legacy paths served by existing smart-router handlers ---

router.add_api_route(
    "/research-status/{job_id}",
    get_research_job_status,
    methods=["GET"],
    response_model=ResearchJobStatusResponse,
)
router.add_api_route("/kb-it/{job_id}", get_kb_it_status, methods=["GET"])
router.add_api_websocket_route("/ws/research/{job_id}", research_job_websocket)


# --- Sync endpoints ---


@router.post("/analyzeLog", response_model=AnalyzeLogResponse)
async def analyze_log(
    payload: AnalyzeLogRequest,
    ai_service: AIServiceBase = Depends(get_ai_service_dependency),
) -> AnalyzeLogResponse:
    """Synchronous log analysis under the legacy path."""
    try:
        result = await ai_service.analyze_logs(payload.log_text)
    except AgentExecutionError as e:
        log_agent_failure(logger, e)
        raise HTTPException(status_code=e.http_status, detail=e.message) from e
    return AnalyzeLogResponse(analysis=result["analysis"])


@router.post("/agent-action", response_model=AgentActionResponse)
async def agent_action(
    payload: AgentActionRequest,
    ai_service: AIServiceBase = Depends(get_ai_service_dependency),
) -> AgentActionResponse:
    """Tool-style editor actions, using the legacy prompt builder."""
    prompt = create_prompt_for_action(payload)
    try:
        result, _ = await ai_service.run_agent("kb_dojo", prompt)
    except AgentExecutionError as e:
        log_agent_failure(logger, e)
        raise HTTPException(status_code=e.http_status, detail=e.message) from e
    return AgentActionResponse(result_text=format_agent_result(result, payload.action))


# --- Async research (standard + deep pipelines, provider-agnostic) ---


@router.post("/async-research", response_model=ResearchJobResponse)
async def async_research(
    payload: ResearchRequest,
    ai_service: AIServiceBase = Depends(get_ai_service_dependency),
) -> ResearchJobResponse:
    job_id = f"research_{uuid.uuid4().hex[:8]}_{int(time.time())}"
    register_job_record(
        job_id,
        ai_service,
        query=payload.query,
        context_text=input_preview(payload.context_text),
        progress=f"{payload.research_type.capitalize()} research job created",
    )
    pipeline = (
        run_deep_research_job if payload.research_type == "deep" else run_standard_research_job
    )
    spawn_job(
        job_id,
        pipeline(
            job_id,
            payload.query,
            ai_service,
            context_text=payload.context_text,
            context_refs=payload.context_refs,
        ),
    )
    return ResearchJobResponse(job_id=job_id, status=ResearchJobStatus.QUEUED)


# --- Async improvement jobs ---


def register_job_record(job_id: str, ai_service: AIServiceBase, **fields: Any) -> None:
    """Create the standard job-store record for a parity job."""
    research_jobs[job_id] = {
        "job_id": job_id,
        "status": ResearchJobStatus.QUEUED,
        "created_at": time.time(),
        "updated_at": time.time(),
        "provider": ai_service.get_service_name(),
        "result": None,
        "error": None,
        **fields,
    }


async def _run_improve_versions_job(
    job_id: str, request: DualImproveRequest, ai_service: AIServiceBase
) -> None:
    """Produce concise/detailed versions, matching the legacy result shape."""
    try:
        await send_job_update(job_id, ResearchJobStatus.SEARCHING, "Improving text...")
        response = await ai_service.dual_improve_text(request)
        result_data = {
            "original_text": response.original_text,
            "versions": [version.model_dump() for version in response.versions],
        }
        await send_job_update(
            job_id,
            ResearchJobStatus.COMPLETED,
            "Improvement complete - versions ready",
            result=result_data,
        )
    except AgentExecutionError as e:
        log_agent_failure(logger, e, job_id=job_id)
        await send_job_update(
            job_id, ResearchJobStatus.FAILED, "Improvement failed", error=e.message
        )


@router.post("/async-improve", response_model=ResearchJobResponse)
async def async_improve(
    payload: ImproveRequest,
    ai_service: AIServiceBase = Depends(get_ai_service_dependency),
) -> ResearchJobResponse:
    job_id = f"improve_{uuid.uuid4().hex[:8]}_{int(time.time())}"
    register_job_record(
        job_id,
        ai_service,
        query=f"Improve: {payload.prompt[:50]}...",
        selected_text=input_preview(payload.selected_text),
        prompt=input_preview(payload.prompt),
        progress="Improvement job created",
    )
    request = DualImproveRequest(selected_text=payload.selected_text, prompt=payload.prompt)
    spawn_job(job_id, _run_improve_versions_job(job_id, request, ai_service))
    return ResearchJobResponse(job_id=job_id, status=ResearchJobStatus.QUEUED)


@router.post("/async-dual-improve", response_model=ResearchJobResponse)
async def async_dual_improve(
    payload: DualImproveRequest,
    ai_service: AIServiceBase = Depends(get_ai_service_dependency),
) -> ResearchJobResponse:
    job_id = f"dual_improve_{uuid.uuid4().hex[:8]}_{int(time.time())}"
    register_job_record(
        job_id,
        ai_service,
        query=f"Dual Improve: {payload.prompt[:50]}...",
        selected_text=input_preview(payload.selected_text),
        prompt=input_preview(payload.prompt),
        progress="Dual improvement job created",
    )
    spawn_job(job_id, _run_improve_versions_job(job_id, payload, ai_service))
    return ResearchJobResponse(job_id=job_id, status=ResearchJobStatus.QUEUED)


# --- Async log analysis ---


async def _run_log_analysis_job(job_id: str, log_text: str, ai_service: AIServiceBase) -> None:
    try:
        await send_job_update(job_id, ResearchJobStatus.PLANNING, "Analyzing logs...")
        result = await ai_service.analyze_logs(log_text)
        result_payload = {
            "analysis_report": result["analysis"],
            "issues": [],
            "summary": "",
            "sources": [],
        }
        await send_job_update(
            job_id,
            ResearchJobStatus.COMPLETED,
            "Log analysis complete.",
            result=result_payload,
        )
    except AgentExecutionError as e:
        log_agent_failure(logger, e, job_id=job_id)
        await send_job_update(
            job_id, ResearchJobStatus.FAILED, "Log analysis failed", error=e.message
        )


@router.post("/async-log-analysis", response_model=ResearchJobResponse)
async def async_log_analysis(
    payload: AnalyzeLogRequest,
    ai_service: AIServiceBase = Depends(get_ai_service_dependency),
) -> ResearchJobResponse:
    job_id = f"loganalysis_{uuid.uuid4().hex[:8]}_{int(time.time())}"
    register_job_record(
        job_id,
        ai_service,
        jobType="log-analysis",
        query=(payload.prompt or "Log analysis job")[:80],
        log_preview=payload.log_text[:200],
        progress="Job created, waiting to start",
    )
    spawn_job(job_id, _run_log_analysis_job(job_id, payload.log_text, ai_service))
    return ResearchJobResponse(job_id=job_id, status=ResearchJobStatus.QUEUED)


# --- Async full-document review ---


async def _run_review_job(job_id: str, full_content: str, ai_service: AIServiceBase) -> None:
    try:
        await send_job_update(job_id, ResearchJobStatus.SEARCHING, "Reviewing document...")
        reviewed, _ = await ai_service.run_agent(
            "kb_dojo", build_review_prompt(full_content), max_turns=20
        )
        result_data = {
            "reviewed_content": reviewed.model_dump(),
            "review_type": "full_document",
            "metadata": {
                "original_length": len(full_content),
                "reviewed_length": len(reviewed.content),
            },
        }
        await send_job_update(
            job_id,
            ResearchJobStatus.COMPLETED,
            "Document review complete - results ready",
            result=result_data,
        )
    except AgentExecutionError as e:
        log_agent_failure(logger, e, job_id=job_id)
        await send_job_update(job_id, ResearchJobStatus.FAILED, "Review failed", error=e.message)


@router.post("/async-full-document-review", response_model=ResearchJobResponse)
async def async_full_document_review(
    payload: dict[str, Any],
    ai_service: AIServiceBase = Depends(get_ai_service_dependency),
) -> ResearchJobResponse:
    full_content = str(payload.get("full_content", ""))
    if not full_content:
        raise HTTPException(status_code=422, detail="full_content is required")
    job_id = f"review_{uuid.uuid4().hex[:8]}_{int(time.time())}"
    register_job_record(
        job_id,
        ai_service,
        query="Full Document Review",
        context_text=input_preview(full_content),
        progress="Document review job created",
    )
    spawn_job(job_id, _run_review_job(job_id, full_content, ai_service))
    return ResearchJobResponse(job_id=job_id, status=ResearchJobStatus.QUEUED)


@router.websocket("/ws/review/{job_id}")
async def review_websocket(websocket: WebSocket, job_id: str) -> None:
    await job_watch_socket(websocket, job_id)
