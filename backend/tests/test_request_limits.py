# backend/tests/test_request_limits.py
"""Tests for request-size limits at the boundary (WP-2.6).

Two layers: Pydantic ``max_length`` on text fields (422 with a clear
message) and the ASGI body-limit middleware (413 before parsing).
"""

import pytest
from fastapi import FastAPI, WebSocket
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api.common.body_limit import BodyLimitMiddleware
from app.models import limits
from app.models.ai_models import AnalyzeLogRequest, ImproveRequest, ResearchRequest


class TestFieldLimits:
    def test_over_limit_log_text_rejected(self):
        with pytest.raises(ValidationError) as exc_info:
            AnalyzeLogRequest(log_text="x" * (limits.MAX_LOG_CHARS + 1), prompt="summarize")

        assert "log_text" in str(exc_info.value)

    def test_log_text_at_limit_accepted(self):
        request = AnalyzeLogRequest(log_text="x" * limits.MAX_LOG_CHARS, prompt="summarize")
        assert len(request.log_text) == limits.MAX_LOG_CHARS

    def test_over_limit_selected_text_rejected(self):
        with pytest.raises(ValidationError):
            ImproveRequest(selected_text="x" * (limits.MAX_DOCUMENT_CHARS + 1), prompt="improve")

    def test_over_limit_query_rejected(self):
        with pytest.raises(ValidationError):
            ResearchRequest(query="x" * (limits.MAX_QUERY_CHARS + 1))

    def test_over_limit_log_post_returns_422_with_message(self, app_in_mode):
        client = TestClient(app_in_mode(use_azure=False))

        response = client.post(
            "/api/ai/analyzeLog",
            json={"log_text": "x" * (limits.MAX_LOG_CHARS + 1), "prompt": "summarize"},
        )

        assert response.status_code == 422
        assert "at most" in response.text  # Pydantic's max_length message


class TestBodyLimitMiddleware:
    @pytest.fixture()
    def client(self):
        app = FastAPI()

        @app.post("/echo")
        async def echo(payload: dict) -> dict:
            return {"received": len(str(payload))}

        app.add_middleware(
            BodyLimitMiddleware,
            max_body_bytes=1024,
            path_overrides={"/roomy": 10 * 1024},
        )

        @app.post("/roomy")
        async def roomy(payload: dict) -> dict:
            return {"ok": True}

        return TestClient(app)

    def test_small_body_passes(self, client):
        response = client.post("/echo", json={"text": "hello"})
        assert response.status_code == 200

    def test_declared_oversize_body_rejected_413(self, client):
        response = client.post("/echo", json={"text": "x" * 2048})

        assert response.status_code == 413
        assert "too large" in response.json()["detail"].lower()

    def test_undeclared_oversize_body_rejected_413(self, client):
        """Chunked upload with no Content-Length is counted as it streams."""

        def chunks():
            for _ in range(8):
                yield b"x" * 512

        response = client.post("/echo", content=chunks())
        assert response.status_code == 413

    def test_path_override_grants_higher_ceiling(self, client):
        big = {"text": "x" * 2048}  # over the 1 KB default, under the 10 KB override

        response = client.post("/roomy", json=big)
        assert response.status_code == 200

    def test_websocket_scope_untouched(self):
        app = FastAPI()

        @app.websocket("/ws")
        async def ws_endpoint(websocket: WebSocket):
            await websocket.accept()
            await websocket.send_text("hi")
            await websocket.close()

        app.add_middleware(BodyLimitMiddleware, max_body_bytes=1)

        client = TestClient(app)
        with client.websocket_connect("/ws") as ws:
            assert ws.receive_text() == "hi"
