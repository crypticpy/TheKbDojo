# backend/app/api/ai/agents.py
"""Named-agent passthrough endpoints (WP-5.2 split).

Run any registered agent by name, synchronously or as a streaming
WebSocket session.
"""

import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect

from ...ai.errors import AgentExecutionError, log_agent_failure
from ...services import AIServiceBase, get_ai_service_dependency

logger = logging.getLogger(__name__)

router = APIRouter(tags=["AI Services"])


@router.post("/agent/{agent_name}")
async def run_agent(
    agent_name: str,
    request: dict[str, Any],
    ai_service: AIServiceBase = Depends(get_ai_service_dependency),
) -> dict[str, Any]:
    """
    Run a named agent using the configured AI service.
    """
    try:
        input_text = request.get("input", "")
        max_turns = request.get("max_turns", 10)

        logger.info(f"Running agent '{agent_name}' with {ai_service.get_service_name()}")
        output, sources = await ai_service.run_agent(agent_name, input_text, max_turns)

        result = {"output": output, "agent": agent_name, "provider": ai_service.get_service_name()}

        if sources:
            result["sources"] = [s.dict() if hasattr(s, "dict") else s for s in sources]

        return result
    except AgentExecutionError as e:
        log_agent_failure(logger, e)
        raise HTTPException(status_code=e.http_status, detail=e.message) from e
    except Exception as e:
        logger.error(f"Agent execution failed for '{agent_name}': {e}")
        raise HTTPException(status_code=500, detail=str(e)) from e


@router.websocket("/agent/{agent_name}/stream")
async def stream_agent(
    websocket: WebSocket,
    agent_name: str,
    ai_service: AIServiceBase = Depends(get_ai_service_dependency),
):
    """
    Stream agent responses via WebSocket.
    """
    await websocket.accept()

    try:
        # Receive input
        data = await websocket.receive_json()
        input_text = data.get("input", "")

        logger.info(f"Streaming agent '{agent_name}' with {ai_service.get_service_name()}")

        # Stream responses
        async for event in ai_service.stream_agent(agent_name, input_text):
            await websocket.send_json(event)

        # Send completion event
        await websocket.send_json(
            {"type": "complete", "agent": agent_name, "provider": ai_service.get_service_name()}
        )

    except WebSocketDisconnect:
        logger.info(f"WebSocket disconnected for agent '{agent_name}'")
    except Exception as e:
        logger.error(f"Agent streaming failed for '{agent_name}': {e}")
        await websocket.send_json({"type": "error", "error": str(e)})
    finally:
        await websocket.close()
