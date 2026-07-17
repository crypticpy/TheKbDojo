"""Real tests for AI engine functionality without excessive mocking."""

import sys
from pathlib import Path
from typing import Any

# Add the backend directory to the Python path
sys.path.insert(0, str(Path(__file__).parent.parent))


import pytest

from app.ai.engine import truncate_for_log


class TestEngineReal:
    """Test suite for AI engine functions with actual functionality."""

    def test_truncate_for_log_edge_cases(self):
        """Test truncate_for_log with various edge cases."""
        # Test with None
        assert truncate_for_log(None) == "None"

        # Test with empty string
        assert truncate_for_log("") == ""

        # Test with exactly at limit
        exact_limit = "a" * 100
        result = truncate_for_log(exact_limit, str_limit=100)
        assert result == exact_limit  # Should not truncate

        # Test with nested structures
        nested = {"level1": {"level2": {"level3": ["item1", "item2", "item3"]}}}
        result = truncate_for_log(nested)
        assert isinstance(result, str)
        assert "level1" in result

    def test_truncate_for_log_with_special_characters(self):
        """Test truncate_for_log handles special characters properly."""
        # Test with unicode
        unicode_str = "Hello 世界 🌍"
        result = truncate_for_log(unicode_str)
        assert result == unicode_str

        # Test with newlines and tabs
        special_str = "Line1\nLine2\tTabbed"
        result = truncate_for_log(special_str)
        assert result == special_str

        # Test with JSON-like string
        json_str = '{"key": "value", "number": 123}'
        result = truncate_for_log(json_str, str_limit=20)
        assert "truncated" in result
        assert len(result) < 50

    def test_truncate_for_log_with_complex_json(self):
        """Test truncate_for_log with complex JSON-like structures."""
        # Simulate a complex response structure
        complex_data = {
            "type": "content",
            "content": "This is a test response",
            "metadata": {
                "timestamp": "2024-01-01T00:00:00Z",
                "source": "test",
                "nested": {"deep": {"value": "x" * 1000}},  # Long nested value
            },
        }

        # Truncate it
        result = truncate_for_log(complex_data, str_limit=100)

        # Verify the truncation
        assert isinstance(result, str)
        assert len(result) < 500  # Should be truncated
        assert "truncated" in result

    def test_truncate_for_log_with_bytes(self):
        """Test that truncate_for_log handles bytes objects."""
        bytes_data = b"Hello, this is bytes data"

        # Should handle bytes
        result = truncate_for_log(bytes_data)
        assert isinstance(result, str)
        assert "bytes" in result or "Hello" in str(result)

    def test_truncate_for_log_performance(self):
        """Test that truncate_for_log performs well with large inputs."""
        # Create a very large list
        large_list = list(range(10000))

        # Should truncate quickly
        import time

        start = time.time()
        result = truncate_for_log(large_list, list_limit=10)
        elapsed = time.time() - start

        # Should be fast (less than 0.1 seconds)
        assert elapsed < 0.1
        assert "truncated" in result
        assert "10000 items" in result

    def test_truncate_for_log_with_circular_reference(self):
        """Test that truncate_for_log handles circular references."""
        # Create a circular reference
        circular_dict: dict[str, Any] = {"key": "value"}
        circular_dict["self"] = circular_dict

        # Should handle without infinite recursion
        try:
            result = truncate_for_log(circular_dict)
            # Should complete without error
            assert isinstance(result, str)
        except RecursionError:
            pytest.fail("truncate_for_log failed to handle circular reference")
