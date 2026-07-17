"""WP-2.1 acceptance tests for the shared job registry."""

import sys
from pathlib import Path

# Add the backend directory to the Python path
sys.path.insert(0, str(Path(__file__).parent.parent))

import asyncio
import time
from typing import Any

import pytest

from app.ai.errors import AgentExecutionError
from app.api.common.job_registry import (
    INTERRUPTED_MESSAGE,
    InMemoryJobStore,
    JobRegistry,
    spawn_job,
)
from app.models.ai_models import ResearchJobStatus


class FakeSocket:
    """Collects broadcast messages; optionally fails every send."""

    def __init__(self, *, dead: bool = False) -> None:
        self.messages: list[dict[str, Any]] = []
        self.dead = dead

    async def send_json(self, data: dict[str, Any]) -> None:
        if self.dead:
            raise ConnectionError("socket closed")
        self.messages.append(data)


@pytest.fixture
def reg() -> JobRegistry:
    return JobRegistry(InMemoryJobStore(), success_ttl_s=3600, failure_ttl_s=3600)


class TestRecords:
    def test_create_get_update(self, reg):
        record = reg.create("job-1", "research", status=ResearchJobStatus.QUEUED, progress="init")

        assert reg.get("job-1") is record
        assert record["kind"] == "research"

        before = record["updated_at"]
        time.sleep(0.01)
        updated = reg.update("job-1", progress="working")

        assert updated["progress"] == "working"
        assert updated["updated_at"] > before

    def test_update_missing_job_returns_none(self, reg):
        assert reg.update("nope", progress="working") is None


class TestSockets:
    @pytest.mark.asyncio
    async def test_two_sockets_both_receive_broadcasts(self, reg):
        first, second = FakeSocket(), FakeSocket()
        reg.attach("job-1", first)
        reg.attach("job-1", second)

        delivered = await reg.broadcast("job-1", {"status": "searching"})

        assert delivered == 2
        assert first.messages == [{"status": "searching"}]
        assert second.messages == [{"status": "searching"}]

    @pytest.mark.asyncio
    async def test_detach_leaves_the_other_socket(self, reg):
        first, second = FakeSocket(), FakeSocket()
        reg.attach("job-1", first)
        reg.attach("job-1", second)

        reg.detach("job-1", first)
        delivered = await reg.broadcast("job-1", {"status": "done"})

        assert delivered == 1
        assert first.messages == []
        assert second.messages == [{"status": "done"}]

    @pytest.mark.asyncio
    async def test_dead_socket_is_dropped_others_still_served(self, reg):
        dead, alive = FakeSocket(dead=True), FakeSocket()
        reg.attach("job-1", dead)
        reg.attach("job-1", alive)

        delivered = await reg.broadcast("job-1", {"status": "searching"})

        assert delivered == 1
        assert alive.messages == [{"status": "searching"}]
        assert reg.sockets("job-1") == (alive,)


class TestLifecycle:
    @pytest.mark.asyncio
    async def test_terminal_state_schedules_cleanup(self):
        reg = JobRegistry(InMemoryJobStore(), success_ttl_s=0, failure_ttl_s=0)
        reg.create("job-1", "research", status=ResearchJobStatus.SEARCHING)

        reg.set_terminal("job-1", ResearchJobStatus.COMPLETED, result={"ok": True})

        record = reg.get("job-1")
        assert record is not None
        assert record["status"] == ResearchJobStatus.COMPLETED
        await asyncio.sleep(0.05)  # let the zero-TTL cleanup task run
        assert reg.get("job-1") is None

    @pytest.mark.asyncio
    async def test_sweeper_evicts_stale_records(self, reg):
        reg.create("fresh", "research", status=ResearchJobStatus.SEARCHING)
        stale = reg.create("stale", "research", status=ResearchJobStatus.SEARCHING)
        stale["updated_at"] = time.time() - 10_000

        evicted = await reg.sweep(max_age_s=3600)

        assert evicted == 1
        assert reg.get("stale") is None
        assert reg.get("fresh") is not None


class TestSpawnJob:
    @pytest.mark.asyncio
    async def test_timeout_marks_job_failed_and_notifies(self, reg):
        socket = FakeSocket()
        reg.create("job-1", "research", status=ResearchJobStatus.SEARCHING)
        reg.attach("job-1", socket)

        task = spawn_job("job-1", asyncio.sleep(30), timeout=0.01, job_registry=reg)
        await task

        record = reg.get("job-1")
        assert record["status"] == ResearchJobStatus.FAILED
        assert "timed out" in record["error"]
        assert socket.messages and socket.messages[0]["status"] == ResearchJobStatus.FAILED

    @pytest.mark.asyncio
    async def test_agent_error_uses_user_safe_message(self, reg):
        reg.create("job-1", "research", status=ResearchJobStatus.SEARCHING)

        async def boom() -> None:
            raise AgentExecutionError(
                "The provider is unavailable.", provider="openai", agent_name="TestAgent"
            )

        await spawn_job("job-1", boom(), job_registry=reg)

        record = reg.get("job-1")
        assert record["status"] == ResearchJobStatus.FAILED
        assert record["error"] == "The provider is unavailable."

    @pytest.mark.asyncio
    async def test_unexpected_error_gets_generic_message(self, reg):
        reg.create("job-1", "research", status=ResearchJobStatus.SEARCHING)

        async def boom() -> None:
            raise RuntimeError("stack trace internals")

        await spawn_job("job-1", boom(), job_registry=reg)

        record = reg.get("job-1")
        assert record["status"] == ResearchJobStatus.FAILED
        assert "stack trace internals" not in record["error"]

    @pytest.mark.asyncio
    async def test_already_terminal_job_is_left_untouched(self, reg):
        reg.create("job-1", "research", status=ResearchJobStatus.SEARCHING)

        async def finish_then_raise() -> None:
            reg.set_terminal("job-1", ResearchJobStatus.COMPLETED, result={"ok": True})
            raise RuntimeError("late failure after completion")

        await spawn_job("job-1", finish_then_raise(), job_registry=reg)

        record = reg.get("job-1")
        assert record["status"] == ResearchJobStatus.COMPLETED
        assert "error" not in record

    @pytest.mark.asyncio
    async def test_task_is_strongly_referenced_while_running(self, reg):
        started = asyncio.Event()

        async def wait_forever() -> None:
            started.set()
            await asyncio.sleep(30)

        task = spawn_job("job-1", wait_forever(), job_registry=reg)
        await started.wait()

        assert task in reg._tasks
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
        assert task not in reg._tasks


class TestDrain:
    @pytest.mark.asyncio
    async def test_drain_lets_fast_jobs_finish(self, reg):
        reg.create("job-1", "research", status=ResearchJobStatus.SEARCHING)

        async def quick() -> None:
            await asyncio.sleep(0.01)
            reg.set_terminal("job-1", ResearchJobStatus.COMPLETED, result={"ok": True})

        spawn_job("job-1", quick(), job_registry=reg)

        interrupted = await reg.drain(timeout_s=5)

        assert interrupted == 0
        record = reg.get("job-1")
        assert record["status"] == ResearchJobStatus.COMPLETED
        assert "error" not in record

    @pytest.mark.asyncio
    async def test_drain_interrupts_hung_jobs_and_notifies(self, reg):
        socket = FakeSocket()
        reg.create("job-1", "research", status=ResearchJobStatus.SEARCHING)
        reg.attach("job-1", socket)
        started = asyncio.Event()

        async def hang() -> None:
            started.set()
            await asyncio.Event().wait()

        task = spawn_job("job-1", hang(), job_registry=reg)
        await started.wait()

        interrupted = await reg.drain(timeout_s=0.01)

        assert interrupted == 1
        record = reg.get("job-1")
        assert record["status"] == ResearchJobStatus.INTERRUPTED
        assert record["error"] == INTERRUPTED_MESSAGE
        assert socket.messages and socket.messages[0]["status"] == ResearchJobStatus.INTERRUPTED
        with pytest.raises(asyncio.CancelledError):
            await task
        assert task.cancelled()

    @pytest.mark.asyncio
    async def test_spawn_during_drain_is_refused_and_marked_interrupted(self, reg):
        reg.draining = True
        reg.create("job-1", "research", status=ResearchJobStatus.SEARCHING)
        ran = False

        async def work() -> None:
            nonlocal ran
            ran = True

        task = spawn_job("job-1", work(), job_registry=reg)
        await task

        assert ran is False
        record = reg.get("job-1")
        assert record["status"] == ResearchJobStatus.INTERRUPTED
        assert record["error"] == INTERRUPTED_MESSAGE

    @pytest.mark.asyncio
    async def test_interrupt_leaves_terminal_jobs_untouched(self, reg):
        reg.create("job-1", "research", status=ResearchJobStatus.COMPLETED, result={"ok": True})

        assert await reg.interrupt("job-1") is None
        record = reg.get("job-1")
        assert record["status"] == ResearchJobStatus.COMPLETED
        assert "error" not in record
