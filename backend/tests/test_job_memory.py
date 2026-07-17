# backend/tests/test_job_memory.py
"""Tests for the job memory diet (WP-2.7).

Job records must hold bounded previews of request inputs, never the
full text — the running task already owns the full input as arguments.
"""

from unittest.mock import patch

from fastapi.testclient import TestClient

from app.api.common.job_registry import PREVIEW_CHARS, input_preview, job_store


class TestInputPreview:
    def test_short_text_passes_through(self):
        assert input_preview("short") == "short"

    def test_none_passes_through(self):
        assert input_preview(None) is None

    def test_long_text_truncated_with_ellipsis(self):
        long_text = "x" * 10_000

        preview = input_preview(long_text)

        assert preview is not None
        assert len(preview) == PREVIEW_CHARS + 1  # + ellipsis
        assert preview.endswith("…")


class TestJobRecordDiet:
    def test_rootcause_record_stores_previews_not_full_inputs(self, app_in_mode):
        app = app_in_mode(use_azure=False)
        big_input = "y" * 100_000

        with patch("app.api.ai.parity_rootcause.spawn_job"):
            client = TestClient(app)
            response = client.post(
                "/api/ai/rootcause/rootcause-analyze",
                json={
                    "issue_description": big_input,
                    "editor_content": big_input,
                    "context_text": big_input,
                },
            )

        assert response.status_code == 200
        job_id = response.json()["job_id"]
        record = job_store[job_id]
        try:
            for field in ("issue_description", "editor_content", "context_text"):
                assert len(record[field]) <= PREVIEW_CHARS + 1, field
        finally:
            del job_store[job_id]
