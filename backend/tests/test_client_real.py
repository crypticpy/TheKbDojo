"""Real tests for OpenAI client functionality without mocking."""

import sys
from pathlib import Path

# Add the backend directory to the Python path
sys.path.insert(0, str(Path(__file__).parent.parent))

import importlib
import os

import pytest
from fastapi import HTTPException

import app.api.common.client as client_module


class TestOpenAIClientReal:
    """Test suite for OpenAI client with actual functionality."""

    def test_client_initialization_without_api_key(self):
        """Test that client initialization handles missing API key gracefully."""
        # Save the current API key and client state
        original_key = os.environ.get("OPENAI_API_KEY")
        original_client = client_module.OPENAI_CLIENT

        try:
            # Remove the API key
            if "OPENAI_API_KEY" in os.environ:
                del os.environ["OPENAI_API_KEY"]

            # Set client to None to simulate uninitialized state
            client_module.OPENAI_CLIENT = None

            # Getting the client should raise an HTTPException
            with pytest.raises(HTTPException) as exc_info:
                client_module.get_openai_client()

            assert exc_info.value.status_code == 503
            assert "OpenAI client is not available" in exc_info.value.detail

        finally:
            # Restore the original state
            if original_key:
                os.environ["OPENAI_API_KEY"] = original_key
            client_module.OPENAI_CLIENT = original_client

    def test_client_with_api_key_present(self):
        """Test client behavior when API key is present."""
        # Save the current state
        original_key = os.environ.get("OPENAI_API_KEY")
        original_client = client_module.OPENAI_CLIENT  # noqa: F841

        try:
            # Set a dummy API key
            os.environ["OPENAI_API_KEY"] = "sk-dummy-key-for-testing"

            # Reload the module to trigger initialization
            importlib.reload(client_module)

            # Check if client was initialized (may be None if OpenAI rejects dummy key)
            # But the important thing is the function behavior
            if client_module.OPENAI_CLIENT is not None:
                # Getting the client should return the instance
                client = client_module.get_openai_client()
                assert client is not None
                assert client is client_module.OPENAI_CLIENT
            else:
                # If initialization failed, get_openai_client should raise
                with pytest.raises(HTTPException) as exc_info:
                    client_module.get_openai_client()
                assert exc_info.value.status_code == 503

        finally:
            # Restore the original state
            if original_key:
                os.environ["OPENAI_API_KEY"] = original_key
            else:
                if "OPENAI_API_KEY" in os.environ:
                    del os.environ["OPENAI_API_KEY"]
            # Reload to restore original state
            importlib.reload(client_module)

    def test_handle_openai_error_function(self):
        """Test that handle_openai_error properly raises HTTPException."""
        from openai import OpenAIError

        # Create a test error
        test_error = OpenAIError("Test error message")

        # Should raise HTTPException
        with pytest.raises(HTTPException) as exc_info:
            client_module.handle_openai_error(test_error, "test_endpoint")

        assert exc_info.value.status_code == 500
        assert "OpenAI API error" in exc_info.value.detail
        assert "Test error message" in exc_info.value.detail
