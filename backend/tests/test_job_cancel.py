"""WP-4.2 acceptance tests: cancelling an async job of any kind."""

import sys
from pathlib import Path

# Add the backend directory to the Python path
sys.path.insert(0, str(Path(__file__).parent.parent))

import asyncio
from typing import Any

import pytest

import app.main  # noqa: F401  (import order: the app wires the packages)
from app.api.common.job_registry import InMemoryJobStore, JobRegistry, spawn_job
from app.api.common.models import send_job_update
from app.models.ai_models import ResearchJobStatus


class FakeSocket:
    """Collects broadcast messages."""

    def __init__(self) -> None:
        self.messages: list[dict[str, Any]] = []

    async def send_json(self, data: dict[str, Any]) -> None:
        self.messages.append(data)


@pytest.fixture
def reg() -> JobRegistry:
    return JobRegistry(InMemoryJobStore(), success_ttl_s=3600, failure_ttl_s=3600)


class TestRegistryCancel:
    @pytest.mark.asyncio
    async def test_cancel_mid_run_flips_status_and_stops_the_coroutine(self, reg):
        socket = FakeSocket()
        reg.create("job-1", "research", status=ResearchJobStatus.SEARCHING)
        reg.attach("job-1", socket)

        started = asyncio.Event()
        finished = asyncio.Event()

        async def long_job() -> None:
            started.set()
            await asyncio.sleep(30)
            finished.set()  # must never run

        task = spawn_job("job-1", long_job(), job_registry=reg)
        await started.wait()

        record = await reg.cancel("job-1")

        assert record is not None
        assert record["status"] == ResearchJobStatus.CANCELLED
        assert socket.messages == [
            {
                "job_id": "job-1",
                "status": ResearchJobStatus.CANCELLED,
                "progress": "Cancelled by user",
            }
        ]

        with pytest.raises(asyncio.CancelledError):
            await task
        assert not finished.is_set()
        assert task not in reg._tasks  # released once done

    @pytest.mark.asyncio
    async def test_cancel_unknown_job_returns_none(self, reg):
        assert await reg.cancel("nope") is None

    @pytest.mark.asyncio
    async def test_cancel_terminal_job_is_a_no_op(self, reg):
        reg.create("job-1", "research", status=ResearchJobStatus.SEARCHING)
        reg.set_terminal("job-1", ResearchJobStatus.COMPLETED, result={"ok": True})

        assert await reg.cancel("job-1") is None
        record = reg.get("job-1")
        assert record is not None and record["status"] == ResearchJobStatus.COMPLETED

    @pytest.mark.asyncio
    async def test_late_progress_update_cannot_resurrect_a_cancelled_job(self, reg, monkeypatch):
        """A coroutine racing its own cancellation must not un-terminal the job."""
        import app.api.common.models as common_models

        monkeypatch.setattr(common_models, "registry", reg)
        reg.create("job-1", "research", status=ResearchJobStatus.SEARCHING)

        await reg.cancel("job-1")
        await send_job_update("job-1", ResearchJobStatus.SEARCHING, "still going...")

        record = reg.get("job-1")
        assert record is not None and record["status"] == ResearchJobStatus.CANCELLED


class TestCancelEndpoint:
    @pytest.fixture
    def client(self, app_in_mode):
        from fastapi.testclient import TestClient

        return TestClient(app_in_mode(use_azure=False))

    def test_cancel_running_job_returns_cancelled(self, client):
        from app.api.common.job_registry import registry

        registry.create("cancel-test-1", "research", status=ResearchJobStatus.SEARCHING)
        try:
            response = client.post("/api/ai/jobs/cancel-test-1/cancel")

            assert response.status_code == 200
            assert response.json()["status"] == "cancelled"
            record = registry.get("cancel-test-1")
            assert record is not None and record["status"] == ResearchJobStatus.CANCELLED
        finally:
            registry.store.delete("cancel-test-1")

    def test_cancel_unknown_job_returns_404(self, client):
        assert client.post("/api/ai/jobs/does-not-exist/cancel").status_code == 404

    def test_cancel_terminal_job_returns_409(self, client):
        from app.api.common.job_registry import registry

        registry.create("cancel-test-2", "research", status=ResearchJobStatus.COMPLETED)
        try:
            assert client.post("/api/ai/jobs/cancel-test-2/cancel").status_code == 409
        finally:
            registry.store.delete("cancel-test-2")
