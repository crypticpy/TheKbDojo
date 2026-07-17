# backend/app/api/ai/parity_rootcause.py
"""Root-cause-analysis legacy paths for the smart AI router (WP-3.1).

The frontend's incident flow calls the rootcause endpoints under their
nested legacy prefix (``/rootcause/rootcause-analyze`` etc., an artifact
of how the legacy routers were included). This module preserves those
exact paths, provider-agnostically, alongside the rest of the parity
surface in ``parity.py``.
"""

import logging
import time
import uuid

from fastapi import APIRouter, Depends, HTTPException, WebSocket

from ...models.ai_models import (
    ResearchJobStatus,
    RootCauseAnalysisRequest,
    RootCauseJobResponse,
    RootCauseJobStatusResponse,
)
from ...services import AIServiceBase, get_ai_service_dependency
from ..common.job_registry import input_preview, registry, spawn_job
from ..common.ws import job_watch_socket
from .parity import register_job_record
from .rootcause_jobs import run_rootcause_job

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/rootcause")


@router.post("/rootcause-analyze", response_model=RootCauseJobResponse)
async def rootcause_analyze(
    payload: RootCauseAnalysisRequest,
    ai_service: AIServiceBase = Depends(get_ai_service_dependency),
) -> RootCauseJobResponse:
    job_id = f"rootcause_{uuid.uuid4().hex[:8]}_{int(time.time())}"
    register_job_record(
        job_id,
        ai_service,
        issue_description=input_preview(payload.issue_description),
        editor_content=input_preview(payload.editor_content),
        context_text=input_preview(payload.context_text),
        analysis_type=payload.analysis_type,
        progress="Root cause analysis job created",
    )
    spawn_job(job_id, run_rootcause_job(job_id, payload, ai_service))
    return RootCauseJobResponse(job_id=job_id, status=ResearchJobStatus.QUEUED)


@router.get("/rootcause-status/{job_id}", response_model=RootCauseJobStatusResponse)
async def rootcause_status(job_id: str) -> RootCauseJobStatusResponse:
    job = registry.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail=f"Root cause analysis job {job_id} not found")
    response = RootCauseJobStatusResponse(
        job_id=job_id,
        status=job["status"],
        progress=job.get("progress", ""),
        query_updates=job.get("query_updates", []),
    )
    if job["status"] == ResearchJobStatus.COMPLETED and job.get("result"):
        response.result = job["result"]
    if job.get("error"):
        response.error = job["error"]
    return response


@router.websocket("/ws/rootcause/{job_id}")
async def rootcause_websocket(websocket: WebSocket, job_id: str) -> None:
    await job_watch_socket(websocket, job_id)
