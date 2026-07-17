# backend/app/api/ai/websockets.py
"""Job-watching WebSocket endpoints (WP-5.2 split).

Watch-only sockets for the research and KB-IT job kinds: attach to the
shared registry, send the current status, then hand off to the shared
keepalive loop.
"""

import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from ..common.job_registry import registry
from ..common.models import research_jobs
from ..common.ws import websocket_keepalive_loop

logger = logging.getLogger(__name__)

router = APIRouter(tags=["AI Services"])


@router.websocket("/research/ws/{job_id}")
async def research_job_websocket(websocket: WebSocket, job_id: str):
    """
    WebSocket endpoint for real-time research job updates.
    """
    await websocket.accept()

    # Register client (many sockets may watch one job)
    registry.attach(job_id, websocket)

    try:
        # Send initial status
        if job_id in research_jobs:
            job = research_jobs[job_id]
            await websocket.send_json(
                {"job_id": job_id, "status": job["status"], "progress": job["progress"]}
            )

        # Keep the connection healthy; detaches the socket when done.
        await websocket_keepalive_loop(websocket, job_id)

    except WebSocketDisconnect:
        logger.info(f"WebSocket disconnected for job {job_id}")
    finally:
        # Idempotent backstop for paths that fail before/around the loop
        registry.detach(job_id, websocket)


@router.websocket("/ws/kbit/{job_id}")
async def kb_it_websocket(websocket: WebSocket, job_id: str):
    logger.info("WebSocket connection request received for KB-IT job %s", job_id)

    try:
        await websocket.accept()

        # Validate job
        if job_id not in research_jobs:
            await websocket.send_json(
                {
                    "job_id": job_id,
                    "status": "not_found",
                    "error": "Job not found",
                }
            )
            return

        # Store connection (many sockets may watch one job)
        registry.attach(job_id, websocket)
        logger.info(
            "Attached KB-IT client, job now has %d watcher(s)",
            len(registry.sockets(job_id)),
        )

        # Send initial status
        job = research_jobs[job_id]
        try:
            await websocket.send_json(
                {
                    "job_id": job_id,
                    "status": job.get("status", "unknown"),
                    "progress": job.get("progress", ""),
                }
            )
        except Exception:
            return

        # Keep the connection healthy; detaches the socket when done.
        await websocket_keepalive_loop(websocket, job_id)
    finally:
        # Idempotent backstop for paths that fail before/around the loop
        registry.detach(job_id, websocket)
