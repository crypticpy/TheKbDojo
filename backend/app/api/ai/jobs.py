# backend/app/api/ai/jobs.py
"""Async job endpoints: creation, status, and lifecycle (WP-4.2 / WP-5.2).

Every async job — research, root cause, KB-IT, log analysis, improve,
document review — lives in the shared job registry, so one cancel
endpoint covers them all: it stops the spawned task, marks the record
``cancelled``, and broadcasts the terminal update to watching sockets.
"""

import logging
import time
import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException

from ...ai.errors import AgentExecutionError, log_agent_failure
from ...models.ai_models import (
    ResearchJobResponse,
    ResearchJobStatus,
    ResearchJobStatusResponse,
    ResearchRequest,
)
from ...services import AIServiceBase, get_ai_service_dependency
from ..common.job_registry import TERMINAL_STATUSES, registry, spawn_job
from ..common.models import research_jobs, send_job_update

logger = logging.getLogger(__name__)

router = APIRouter(tags=["AI Jobs"])


# === Job Creation ===


@router.post("/kb-it")
async def create_kb_article(
    request: dict[str, Any], ai_service: AIServiceBase = Depends(get_ai_service_dependency)
) -> dict[str, Any]:
    """
    Create a KB article as an async job to preserve frontend expectations.

    - Returns a job_id immediately (prefixed with 'kb-it_')
    - Runs generation in the background using the configured AI service
    - Sends status updates via WebSocket (/api/ai/ws/kbit/{job_id})
    - Supports polling at /api/ai/research/kb-it/{job_id}
    """
    try:
        content = request.get("query", "") or request.get("content", "")
        if not content:
            raise HTTPException(status_code=400, detail="Missing 'query' or 'content'")

        job_id = f"kb-it_{uuid.uuid4()}"
        research_jobs[job_id] = {
            "job_id": job_id,
            "status": ResearchJobStatus.PLANNING,
            "progress": "Initializing KB-IT generation...",
            "created_at": time.time(),
            "updated_at": time.time(),
            "query": content[:50] + ("..." if len(content) > 50 else ""),
            "provider": ai_service.get_service_name(),
        }

        async def run_kb_it_job() -> None:
            try:
                await send_job_update(
                    job_id, ResearchJobStatus.PLANNING, "Starting KB article generation..."
                )
                await send_job_update(
                    job_id, ResearchJobStatus.SEARCHING, "Researching sources for KB article..."
                )

                result = await ai_service.create_kb_article(content)

                await send_job_update(
                    job_id, ResearchJobStatus.SYNTHESIZING, "Finalizing KB article..."
                )

                result_data = {
                    "kb_article": result.get("kb_article", ""),
                    "sources": result.get("sources", []),
                    "metadata": result.get("metadata", {}),
                }

                # send_job_update schedules cleanup off the terminal state
                await send_job_update(
                    job_id,
                    ResearchJobStatus.COMPLETED,
                    "KB article generation complete",
                    result=result_data,
                )
            except AgentExecutionError as e:
                log_agent_failure(logger, e, job_id=job_id)
                await send_job_update(
                    job_id,
                    ResearchJobStatus.FAILED,
                    "KB article generation failed",
                    error=e.message,
                )
            except Exception as e:
                await send_job_update(
                    job_id,
                    ResearchJobStatus.FAILED,
                    "KB article generation failed",
                    error=str(e),
                )

        spawn_job(job_id, run_kb_it_job())

        return {
            "job_id": job_id,
            "status": "processing",
            "message": "KB-IT article generation started",
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Create KB article failed: {e}")
        raise HTTPException(status_code=500, detail=str(e)) from e


@router.post("/research/async", response_model=ResearchJobResponse)
async def start_async_research(
    request: ResearchRequest, ai_service: AIServiceBase = Depends(get_ai_service_dependency)
) -> ResearchJobResponse:
    """
    Start an asynchronous research job.

    Returns a job ID that can be used to track progress via WebSocket or polling.
    """
    job_id = str(uuid.uuid4())

    # Initialize job in memory
    research_jobs[job_id] = {
        "job_id": job_id,
        "status": ResearchJobStatus.QUEUED,
        "progress": "Initializing research...",
        "created_at": time.time(),
        "updated_at": time.time(),
        "query": request.query,
        "depth": request.research_type,
        "provider": ai_service.get_service_name(),
    }

    # Start async research task
    async def run_research():
        try:
            # Update status
            research_jobs[job_id]["status"] = ResearchJobStatus.SEARCHING
            research_jobs[job_id]["progress"] = "Researching topic..."
            await send_job_update(job_id, ResearchJobStatus.SEARCHING, "Researching topic...")

            # Run research
            content, sources = await ai_service.research_topic(request.query, request.research_type)

            # Store results
            result = {
                "content": content,
                "sources": [s.dict() if hasattr(s, "dict") else s for s in sources],
                "query": request.query,
                "provider": ai_service.get_service_name(),
            }

            research_jobs[job_id].update(
                {
                    "status": ResearchJobStatus.COMPLETED,
                    "progress": "Research completed",
                    "result": result,
                    "updated_at": time.time(),
                }
            )

            await send_job_update(job_id, ResearchJobStatus.COMPLETED, "Research completed", result)

        except AgentExecutionError as e:
            log_agent_failure(logger, e, job_id=job_id)
            research_jobs[job_id].update(
                {
                    "status": ResearchJobStatus.FAILED,
                    "progress": "Research failed",
                    "error": e.message,
                    "updated_at": time.time(),
                }
            )

            await send_job_update(
                job_id, ResearchJobStatus.FAILED, "Research failed", error=e.message
            )
        except Exception as e:
            logger.error(f"Async research failed for job {job_id}: {e}")
            research_jobs[job_id].update(
                {
                    "status": ResearchJobStatus.FAILED,
                    "progress": "Research failed",
                    "error": str(e),
                    "updated_at": time.time(),
                }
            )

            await send_job_update(job_id, ResearchJobStatus.FAILED, "Research failed", error=str(e))

    # Start background task
    spawn_job(job_id, run_research())

    return ResearchJobResponse(
        job_id=job_id,
        status=ResearchJobStatus.QUEUED,
        message="Research job started",
        provider=ai_service.get_service_name(),
    )


# === Job Status ===


@router.get("/research/status/{job_id}", response_model=ResearchJobStatusResponse)
async def get_research_job_status(job_id: str) -> ResearchJobStatusResponse:
    """
    Get the status of an async research job.
    """
    if job_id not in research_jobs:
        raise HTTPException(status_code=404, detail="Job not found")

    job = research_jobs[job_id]

    response = ResearchJobStatusResponse(
        job_id=job_id,
        status=job["status"],
        progress=job["progress"],
        created_at=job["created_at"],
        updated_at=job["updated_at"],
    )

    if "result" in job:
        response.result = job["result"]

    if "error" in job:
        response.error = job["error"]

    return response


@router.get("/research/kb-it/{job_id}")
async def get_kb_it_status(job_id: str) -> dict[str, Any]:
    if job_id not in research_jobs:
        raise HTTPException(status_code=404, detail="Job not found")
    return research_jobs[job_id]


# === Job Lifecycle ===


@router.post("/jobs/{job_id}/cancel")
async def cancel_job(job_id: str) -> dict:
    """Cancel a running job of any kind."""
    record = registry.get(job_id)
    if record is None:
        raise HTTPException(status_code=404, detail=f"Job {job_id} not found")
    if record.get("status") in TERMINAL_STATUSES:
        raise HTTPException(status_code=409, detail=f"Job is already {record['status']}")

    cancelled = await registry.cancel(job_id)
    if cancelled is None:  # raced another canceller or a terminal update
        record = registry.get(job_id) or record
        raise HTTPException(status_code=409, detail=f"Job is already {record.get('status')}")

    logger.info("[%s] Job cancelled by user request", job_id)
    return {
        "job_id": job_id,
        "status": cancelled["status"],
        "progress": cancelled.get("progress"),
    }
