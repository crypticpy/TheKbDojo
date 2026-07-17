"""Tests for OpenAI client initialization and error handling."""

import sys
from pathlib import Path

# Add the backend directory to the Python path
sys.path.insert(0, str(Path(__file__).parent.parent))

from unittest.mock import MagicMock, patch

import pytest
from fastapi import HTTPException

# We need to mock the OpenAI import before importing our module
with patch("app.api.common.client.OpenAI"):
    from app.api.common.client import get_openai_client, handle_openai_error


class TestOpenAIClient:
    """Test suite for OpenAI client functionality."""

    def test_get_openai_client_when_none(self):
        """Test that get_openai_client raises HTTPException when client is None."""
        with patch("app.api.common.client.OPENAI_CLIENT", None):
            with pytest.raises(HTTPException) as exc_info:
                get_openai_client()

            assert exc_info.value.status_code == 503
            assert "OpenAI client is not available" in exc_info.value.detail

    def test_get_openai_client_when_initialized(self):
        """Test that get_openai_client returns client when initialized."""
        mock_client = MagicMock()
        with patch("app.api.common.client.OPENAI_CLIENT", mock_client):
            result = get_openai_client()
            assert result == mock_client

    def test_handle_openai_error(self):
        """Test that handle_openai_error raises appropriate HTTPException."""
        from openai import OpenAIError

        mock_error = OpenAIError("Test error")

        with pytest.raises(HTTPException) as exc_info:
            handle_openai_error(mock_error, "test_endpoint")

        assert exc_info.value.status_code == 500
        assert "OpenAI API error" in exc_info.value.detail
