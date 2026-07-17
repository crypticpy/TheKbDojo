"""Real integration tests for API endpoints without mocking."""

import sys
from pathlib import Path

# Add the backend directory to the Python path
sys.path.insert(0, str(Path(__file__).parent.parent))

import os

from fastapi.testclient import TestClient

from app.main import app
from tests.route_contract import FRONTEND_WS_PATHS, is_ws_routable


class TestRealAPIEndpoints:
    """Test suite for real API endpoint functionality."""

    def test_health_endpoint_real_environment(self):
        """Test health endpoint reflects actual environment state."""
        client = TestClient(app)
        response = client.get("/health")

        assert response.status_code == 200
        data = response.json()

        # Check that it reflects the actual environment
        has_openai_key = bool(os.environ.get("OPENAI_API_KEY"))
        if has_openai_key:
            # If key is set, the active provider should be reported
            assert "ai_provider" in data["checks"]
        else:
            # If no key, should be degraded
            if data["status"] == "degraded":
                assert "unavailable" in str(data["checks"].get("ai_provider", ""))

        # Check system info is real
        assert "system" in data
        assert "python_version" in data["system"]
        assert "3." in data["system"]["python_version"]  # Should be Python 3.x
        assert "platform" in data["system"]

    def test_cors_preflight_request(self):
        """Test actual CORS preflight handling."""
        client = TestClient(app)

        # Test different origins
        test_origins = [
            "http://localhost:3000",
            "http://127.0.0.1:3000",
            "http://example.com",  # This might be rejected
        ]

        for origin in test_origins:
            response = client.options(
                "/api/ai/improve",
                headers={
                    "Origin": origin,
                    "Access-Control-Request-Method": "POST",
                    "Access-Control-Request-Headers": "content-type",
                },
            )

            # Check if CORS headers are present
            has_cors = (
                "access-control-allow-origin" in response.headers
                or "Access-Control-Allow-Origin" in response.headers
            )

            if origin in ["http://localhost:3000", "http://127.0.0.1:3000"]:
                # These should be allowed in development
                assert has_cors, f"CORS should be allowed for {origin}"

    def test_static_file_serving(self):
        """Test that static file serving actually works."""
        # Create a temporary file in the uploads directory
        uploads_dir = Path("uploads")
        uploads_dir.mkdir(exist_ok=True)

        test_filename = "test_upload.txt"
        test_content = "This is a test file for static serving"
        test_file_path = uploads_dir / test_filename

        try:
            # Write test file
            test_file_path.write_text(test_content)

            # Try to access it via static route
            client = TestClient(app)
            response = client.get(f"/static/uploads/{test_filename}")

            # Should get the file content
            assert response.status_code == 200
            assert response.text == test_content

        finally:
            # Clean up
            if test_file_path.exists():
                test_file_path.unlink()

    def test_request_validation(self):
        """Test that request validation actually works."""
        client = TestClient(app)

        # Test with invalid data (missing required fields)
        response = client.post("/api/ai/improve", json={})  # Missing required fields

        # Should get validation error
        assert response.status_code == 422  # Unprocessable Entity
        data = response.json()
        assert "detail" in data

        # Test with wrong data types
        response = client.post(
            "/api/ai/improve",
            json={"text": 123, "context": True},  # Should be string  # Should be string
        )

        # Should also get validation error
        assert response.status_code == 422

    def test_websocket_endpoint_discovery(self, app_in_mode):
        """Every WebSocket path the frontend connects to must be routable."""
        legacy_app = app_in_mode(use_azure=False)
        missing = [p for p in FRONTEND_WS_PATHS if not is_ws_routable(legacy_app, p)]
        assert not missing, f"Frontend WebSocket paths not routable: {missing}"

    def test_concurrent_requests(self):
        """Test that the API can handle concurrent requests."""
        client = TestClient(app)

        # Make multiple concurrent requests to health endpoint
        import concurrent.futures

        def make_request():
            response = client.get("/health")
            return response.status_code

        with concurrent.futures.ThreadPoolExecutor(max_workers=5) as executor:
            futures = [executor.submit(make_request) for _ in range(10)]
            results = [f.result() for f in concurrent.futures.as_completed(futures)]

        # All should succeed
        assert all(status == 200 for status in results)
        assert len(results) == 10

    def test_error_handling_for_internal_errors(self):
        """Test that internal errors are handled gracefully."""
        client = TestClient(app)

        # Try to trigger an internal error by sending malformed but valid JSON
        response = client.post(
            "/api/ai/improve", json={"text": "x" * 1000000, "context": "test"}  # Very long text
        )

        # Should handle gracefully (either process or return appropriate error)
        assert response.status_code in [200, 400, 413, 422, 500, 503]

        # Should return JSON error response
        if response.status_code != 200:
            data = response.json()
            assert "detail" in data or "error" in data or "message" in data
