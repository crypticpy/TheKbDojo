"""Tests for AI engine functionality."""

import sys
from pathlib import Path

# Add the backend directory to the Python path
sys.path.insert(0, str(Path(__file__).parent.parent))

from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.ai.engine import run_agent_task, truncate_for_log
from app.ai.errors import AgentExecutionError


class TestEngine:
    """Test suite for AI engine functions."""

    def test_truncate_for_log_string(self):
        """Test truncating long strings."""
        long_string = "a" * 2000
        result = truncate_for_log(long_string, str_limit=100)
        assert len(result) < 150  # Account for truncation message
        assert "truncated" in result
        assert "2000 chars" in result

    def test_truncate_for_log_short_string(self):
        """Test that short strings are not truncated."""
        short_string = "short"
        result = truncate_for_log(short_string, str_limit=100)
        assert result == short_string

    def test_truncate_for_log_list(self):
        """Test truncating long lists."""
        long_list = list(range(100))
        result = truncate_for_log(long_list, list_limit=5)
        assert "truncated" in result
        assert "100 items" in result

    def test_truncate_for_log_dict(self):
        """Test truncating dictionaries."""
        test_dict = {"key": "value" * 100}
        result = truncate_for_log(test_dict, str_limit=50)
        assert len(result) < 100
        assert "truncated" in result

    @pytest.mark.asyncio
    async def test_run_agent_task_success(self):
        """Test successful agent task execution."""
        mock_agent = MagicMock()
        mock_result = MagicMock()
        mock_result.final_output = "Test output"

        with patch("app.ai.engine.Runner") as mock_runner:
            mock_runner.run = AsyncMock(return_value=mock_result)

            output, sources = await run_agent_task(mock_agent, "test input")

            assert output.content == "Test output"
            assert output.format.name == "TEXT"
            assert sources is None or isinstance(sources, list)
            mock_runner.run.assert_called_once()

    @pytest.mark.asyncio
    async def test_run_agent_task_with_exception(self):
        """Test that agent failures raise AgentExecutionError with provider context."""
        mock_agent = MagicMock()
        mock_agent.name = "test_agent"

        with patch("app.ai.engine.Runner") as mock_runner:
            mock_runner.run = AsyncMock(side_effect=Exception("Test error"))

            with pytest.raises(AgentExecutionError) as exc_info:
                await run_agent_task(mock_agent, "test input")

            error = exc_info.value
            assert error.provider == "openai"
            assert error.agent_name == "test_agent"
            assert "Test error" in error.detail
            assert error.__cause__ is not None
