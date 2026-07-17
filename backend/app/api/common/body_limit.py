# backend/app/api/common/body_limit.py
"""Request-body size ceiling, enforced before parsing (WP-2.6).

Belt-and-braces beneath the per-field Pydantic ``max_length`` caps: a
pure ASGI middleware that rejects oversized HTTP bodies with 413 before
FastAPI buffers or validates anything. A declared ``Content-Length``
over the limit is refused outright; chunked bodies are counted as they
stream and cut off at the limit.

The default ceiling is ``MAX_REQUEST_BODY_MB`` (5 MB). Per-path
overrides exist for routes with their own, larger budgets — the image
upload route enforces its precise ``MAX_UPLOAD_MB`` cap itself, so the
middleware only backstops it with headroom for multipart framing.
"""

import json
import logging
import os
from collections.abc import Awaitable, Callable, MutableMapping
from typing import Any

from starlette.exceptions import HTTPException as StarletteHTTPException

Scope = MutableMapping[str, Any]
Message = MutableMapping[str, Any]
Receive = Callable[[], Awaitable[Message]]
Send = Callable[[Message], Awaitable[None]]

logger = logging.getLogger(__name__)

MAX_REQUEST_BODY_MB = int(os.getenv("MAX_REQUEST_BODY_MB", "5"))


class BodyLimitMiddleware:
    """Reject HTTP request bodies larger than the configured ceiling."""

    def __init__(
        self,
        app: Callable[[Scope, Receive, Send], Awaitable[None]],
        *,
        max_body_bytes: int | None = None,
        path_overrides: dict[str, int] | None = None,
    ) -> None:
        self.app = app
        self.max_body_bytes = (
            MAX_REQUEST_BODY_MB * 1024 * 1024 if max_body_bytes is None else max_body_bytes
        )
        self.path_overrides = path_overrides or {}

    def _limit_for(self, path: str) -> int:
        for prefix, limit in self.path_overrides.items():
            if path.startswith(prefix):
                return limit
        return self.max_body_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        limit = self._limit_for(scope.get("path", ""))

        declared = _content_length(scope)
        if declared is not None and declared > limit:
            await _send_413(send, limit)
            return

        received = 0
        response_started = False

        async def counting_receive() -> Message:
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > limit:
                    raise BodyTooLargeError(limit)
            return message

        async def tracking_send(message: Message) -> None:
            nonlocal response_started
            if message["type"] == "http.response.start":
                response_started = True
            await send(message)

        try:
            await self.app(scope, counting_receive, tracking_send)
        except BodyTooLargeError:
            logger.warning(
                "Rejected oversized request body on %s (> %d bytes)",
                scope.get("path", "?"),
                limit,
            )
            if response_started:
                raise  # headers already sent; can't turn this into a 413
            await _send_413(send, limit)


class BodyTooLargeError(StarletteHTTPException):
    """A streamed request body exceeded the configured ceiling.

    Subclasses ``HTTPException`` so that when it fires while FastAPI is
    reading the body, FastAPI re-raises it untouched (instead of wrapping
    it into a generic 400) and its handler renders the 413.
    """

    def __init__(self, limit: int) -> None:
        super().__init__(status_code=413, detail=_detail(limit))
        self.limit = limit


def _content_length(scope: Scope) -> int | None:
    for name, value in scope.get("headers", []):
        if name == b"content-length":
            try:
                return int(value)
            except ValueError:
                return None
    return None


def _detail(limit: int) -> str:
    return f"Request body too large. Limit is {limit // (1024 * 1024)} MB."


async def _send_413(send: Send, limit: int) -> None:
    body = json.dumps({"detail": _detail(limit)}).encode()
    await send(
        {
            "type": "http.response.start",
            "status": 413,
            "headers": [
                (b"content-type", b"application/json"),
                (b"content-length", str(len(body)).encode()),
            ],
        }
    )
    await send({"type": "http.response.body", "body": body})
