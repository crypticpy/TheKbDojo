"""Integration tests for API endpoints."""

import sys
from pathlib import Path

# Add the backend directory to the Python path
sys.path.insert(0, str(Path(__file__).parent.parent))

from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.main import app
from tests.route_contract import FRONTEND_WS_PATHS, is_ws_routable


class TestHealthEndpoint:
    """Test suite for health endpoint."""

    def test_health_check_success(self):
        """Test that health endpoint returns correct response."""
        client = TestClient(app)
        response = client.get("/health")

        assert response.status_code == 200
        data = response.json()
        assert "status" in data
        assert data["status"] in ["healthy", "degraded"]
        assert "timestamp" in data
        assert "service" in data
        assert data["service"] == "kb-dojo-backend"
        assert "checks" in data
        assert "api" in data["checks"]
        assert data["checks"]["api"] == "ok"

    def test_health_check_without_openai(self, monkeypatch):
        """Health degrades (but stays 200) when the active provider is unavailable."""
        monkeypatch.setenv("USE_AZURE_AI", "false")
        with patch("app.api.common.client.OPENAI_CLIENT", None):
            client = TestClient(app)
            response = client.get("/health")

            assert response.status_code == 200
            data = response.json()
            assert data["status"] == "degraded"
            assert "unavailable" in data["checks"]["ai_provider"]


class TestRootEndpoint:
    """Test suite for root endpoint."""

    def test_root_endpoint(self):
        """Test that root endpoint returns welcome message."""
        client = TestClient(app)
        response = client.get("/")

        assert response.status_code == 200
        data = response.json()
        assert "message" in data
        assert "KB Dojo Backend is running" in data["message"]


class TestAPIEndpoints:
    """Test suite for AI API endpoints."""

    @pytest.mark.asyncio
    async def test_improve_endpoint_missing_openai(self, monkeypatch):
        """Test improve endpoint returns 503 when OpenAI is not configured."""
        # The guard applies to the OpenAI provider, so pin it explicitly.
        # Sync and async clients are constructed together in production, so an
        # unconfigured key means both are None — patch both to mirror that.
        monkeypatch.setenv("USE_AZURE_AI", "false")
        with (
            patch("app.api.common.client.OPENAI_CLIENT", None),
            patch("app.api.common.client.ASYNC_OPENAI_CLIENT", None),
        ):
            client = TestClient(app)
            response = client.post(
                "/api/ai/improve", json={"text": "Test text", "context": "Test context"}
            )

            assert response.status_code == 503
            data = response.json()
            assert "OpenAI client is not available" in data["detail"]

    def test_cors_headers(self):
        """Test that CORS headers are properly set."""
        client = TestClient(app)
        response = client.options(
            "/health",
            headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "GET"},
        )

        # Check that CORS headers are present
        assert (
            "access-control-allow-origin" in response.headers
            or "Access-Control-Allow-Origin" in response.headers
        )


class TestStaticFiles:
    """Test suite for static file serving."""

    def test_uploads_directory_mount(self):
        """Test that uploads directory is properly mounted."""
        # Check that the static route is registered
        routes = [str(route.path) for route in app.routes if hasattr(route, "path")]
        assert any("/static/uploads" in route for route in routes)


class TestWebSocketEndpoints:
    """Test suite for WebSocket endpoints."""

    def test_websocket_routes_registered(self, app_in_mode):
        """Every WebSocket path the frontend connects to must be routable."""
        legacy_app = app_in_mode(use_azure=False)
        missing = [p for p in FRONTEND_WS_PATHS if not is_ws_routable(legacy_app, p)]
        assert not missing, f"Frontend WebSocket paths not routable: {missing}"
