# backend/app/api/common/ws.py
"""Shared WebSocket keepalive loop for job-progress endpoints.

Every job WebSocket handler used to carry its own copy of the same
receive/ping/pong loop, each with slightly different bugs (kb-it counted
successful pings as failures; the research WS only answered the literal
text ``"ping"``). This module is the single correct implementation:

- Waits for client messages with a receive timeout; on timeout, sends a
  server ping to probe the connection.
- The consecutive-failure counter resets on any successful ping *send*
  (a quiet-but-healthy client is not a dead one) and on any received
  message; only failed sends count toward the cap.
- Answers client pings in both wire formats: plain-text ``"ping"`` →
  ``"pong"``, and JSON ``{"type": "ping"}`` → ``{"type": "pong"}``.
- Always detaches the socket from the registry in ``finally``.
"""

import asyncio
import json
import logging
import time

from fastapi import WebSocket, WebSocketDisconnect

from .job_registry import JobRegistry
from .job_registry import registry as _default_registry

logger = logging.getLogger(__name__)

RECEIVE_TIMEOUT_S = 45.0
MAX_PING_FAILURES = 3


async def websocket_keepalive_loop(
    websocket: WebSocket,
    job_id: str,
    *,
    job_registry: JobRegistry | None = None,
) -> None:
    """Hold a job-progress socket open until the client goes away.

    Job updates are pushed by ``registry.broadcast`` from the job task;
    this loop only keeps the connection healthy and answers pings. It
    returns (after detaching the socket) when the client disconnects or
    the connection is deemed dead.
    """
    reg = job_registry if job_registry is not None else _default_registry
    ping_failures = 0

    try:
        while True:
            try:
                message = await asyncio.wait_for(
                    websocket.receive_text(), timeout=RECEIVE_TIMEOUT_S
                )
                ping_failures = 0
                await _answer_client_ping(websocket, job_id, message)

            except TimeoutError:
                # Quiet client — probe the connection with a server ping.
                if await _send_server_ping(websocket, job_id, reg):
                    ping_failures = 0
                else:
                    ping_failures += 1
                    if ping_failures >= MAX_PING_FAILURES:
                        logger.info(
                            "[%s] Connection deemed dead after %d failed pings; closing",
                            job_id,
                            ping_failures,
                        )
                        break

            except WebSocketDisconnect:
                logger.info("[%s] Client disconnected", job_id)
                break

            except (OSError, RuntimeError) as e:
                logger.error("[%s] WebSocket connection error: %s", job_id, e)
                break
    finally:
        reg.detach(job_id, websocket)


async def job_watch_socket(
    websocket: WebSocket,
    job_id: str,
    *,
    job_registry: JobRegistry | None = None,
) -> None:
    """The full lifecycle of a job-progress socket in one call.

    Accepts the connection, attaches it to the registry (so
    ``registry.broadcast`` reaches it), sends the current job status as
    the first frame, then hands off to the keepalive loop. Handlers that
    need nothing beyond watch-this-job semantics should use this instead
    of hand-rolling the sequence.
    """
    reg = job_registry if job_registry is not None else _default_registry
    await websocket.accept()
    reg.attach(job_id, websocket)
    try:
        if record := reg.get(job_id):
            await websocket.send_json(
                {
                    "job_id": job_id,
                    "status": record["status"],
                    "progress": record.get("progress", ""),
                }
            )
        await websocket_keepalive_loop(websocket, job_id, job_registry=job_registry)
    finally:
        # Backstop for a failed initial send; detach is idempotent.
        reg.detach(job_id, websocket)


async def _answer_client_ping(websocket: WebSocket, job_id: str, message: str) -> None:
    """Answer a client ping in whichever format it arrived; ignore other messages."""
    text = message.strip()
    if text.lower() == "ping":
        await websocket.send_text("pong")
        logger.debug("[%s] Answered plain-text client ping", job_id)
        return
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        logger.debug("[%s] Ignoring unrecognized client message", job_id)
        return
    if isinstance(data, dict) and data.get("type") == "ping":
        await websocket.send_json({"type": "pong", "timestamp": time.time()})
        logger.debug("[%s] Answered JSON client ping", job_id)


async def _send_server_ping(websocket: WebSocket, job_id: str, reg: JobRegistry) -> bool:
    """Probe the client with a ping. Returns True if the send succeeded."""
    record = reg.get(job_id) or {}
    try:
        await websocket.send_json(
            {
                "type": "ping",
                "timestamp": time.time(),
                "job_id": job_id,
                "status": record.get("status", "unknown"),
            }
        )
        return True
    except (WebSocketDisconnect, OSError, RuntimeError) as e:
        logger.warning("[%s] Server ping failed: %s", job_id, e)
        return False
