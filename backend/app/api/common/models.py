# backend/app/api/common/models.py
"""Job-update plumbing shared by every async endpoint.

Job records and WebSocket subscribers live in the shared
:mod:`app.api.common.job_registry`; this module keeps the historical
``research_jobs`` name (an alias of the registry's backing store) and the
:func:`send_job_update` helper that job tasks call to persist progress and
notify watchers in one step.
"""

import asyncio
import json
import logging
from typing import Any

from ...models.ai_models import ResearchJobStatus
from .job_registry import TERMINAL_STATUSES, job_store, registry

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Legacy alias: this *is* the registry's backing store, so dict-style access
# in older call sites and registry-based access share one source of truth.
research_jobs: dict[str, dict[str, Any]] = job_store


def _create_websocket_message(
    job_id: str,
    status: ResearchJobStatus,
    progress: str,
    result: dict | None = None,
    error: str | None = None,
    extra_data: dict | None = None,
) -> dict:
    """Create message to send via WebSocket."""
    message = {"job_id": job_id, "status": status, "progress": progress}

    if result is not None:
        # result is a dict payload; keep as-is for JSON
        message["result"] = result  # type: ignore[assignment]
        # Log different content fields based on job type
        if job_id.startswith("kb-it"):
            content = result.get("kb_article", "")
            if isinstance(content, dict):
                content_len = len(content.get("content", ""))
            else:
                content_len = len(content)
            sources_len = len(result.get("sources", []))
            logger.info(
                "[%s] Sending KB-IT result with kb_article length: %d and %d sources",
                job_id,
                content_len,
                sources_len,
            )
        elif job_id.startswith("review"):
            reviewed = result.get("reviewed_content")
            if isinstance(reviewed, dict):
                content_len = len(reviewed.get("content", ""))
            else:
                content_len = len(reviewed or "")
            logger.info(
                "[%s] Sending review result with reviewed_content length: %d", job_id, content_len
            )
        else:
            # Default for research jobs
            summary = result.get("research_summary")
            if isinstance(summary, dict):
                summary_len = len(summary.get("content", ""))
            else:
                summary_len = len(summary or "")
            sources_len = len(result.get("sources", []))
            logger.info(
                "[%s] Sending result with research_summary length: %d and %d sources",
                job_id,
                summary_len,
                sources_len,
            )

    if error is not None:
        message["error"] = error

    # Add any extra data provided to the message
    if extra_data is not None:
        for key, value in extra_data.items():
            message[key] = value
            if key == "query_update":
                logger.info("[%s] Including query_update in message: %s", job_id, value)

    return message


def _persist_job_update(
    job_id: str,
    status: ResearchJobStatus,
    progress: str,
    result: dict | None,
    error: str | None,
) -> None:
    """Persist an update to the registry, creating the record if missing."""
    record = registry.get(job_id)
    if record is None:
        logger.warning("[%s] Attempted to update non-existent job; creating it", job_id)
        registry.create(job_id, kind="unknown")
    elif record.get("status") in TERMINAL_STATUSES:
        # A cancelled/finished job must stay terminal: a coroutine racing
        # its own cancellation may emit one last progress update.
        logger.info("[%s] Ignoring %s update for already-terminal job", job_id, status)
        return

    if status in TERMINAL_STATUSES:
        # set_terminal also schedules cleanup — keyed off terminal state,
        # never off WebSocket disconnect, so poll-only clients keep their
        # results for the full TTL.
        registry.set_terminal(job_id, status, progress=progress, result=result, error=error)
        return

    fields: dict[str, Any] = {"status": status, "progress": progress}
    if result is not None:
        fields["result"] = result
    if error is not None:
        fields["error"] = error
    registry.update(job_id, **fields)


async def send_job_update(
    job_id: str,
    status: ResearchJobStatus,
    progress: str,
    result: dict | None = None,
    error: str | None = None,
    extra_data: dict | None = None,
):
    """
    Persist a job status update and broadcast it to every watching socket.

    Args:
        job_id: The identifier for the research job
        status: The current status of the job
        progress: A description of the current progress
        result: Optional dictionary containing the research results
        error: Optional error message if the job failed
        extra_data: Optional extra fields merged into the WebSocket message
    """
    try:
        _persist_job_update(job_id, status, progress, result, error)

        message = _create_websocket_message(job_id, status, progress, result, error, extra_data)
        msg_str = json.dumps(
            message, default=lambda o: o.__dict__ if hasattr(o, "__dict__") else str(o)
        )
        logger.debug(
            "[%s] Broadcasting update: %s - %s (message size: %d bytes)",
            job_id,
            status,
            progress,
            len(msg_str),
        )
        delivered = await registry.broadcast(job_id, message)

        # For completed jobs with a successful send, follow up with a
        # confirmation frame — some clients race the first result message.
        if delivered and status == ResearchJobStatus.COMPLETED and result is not None:
            await asyncio.sleep(1.0)
            await registry.broadcast(
                job_id,
                {
                    "job_id": job_id,
                    "status": "completed",
                    "progress": "Research complete - results ready",
                    "result": result,
                    "confirmation": True,
                },
            )
            logger.info("[%s] Sent completion confirmation message", job_id)
    except Exception as e:
        logger.exception("[%s] Unexpected error in send_job_update: %s", job_id, e)
