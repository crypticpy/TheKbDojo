# backend/tests/test_concurrency.py
"""Tests for agent-execution admission control (WP-2.2)."""

import asyncio

import pytest

from app.core import concurrency
from app.core.concurrency import agent_slot


@pytest.fixture()
def two_slots(monkeypatch):
    """Pin the process-wide semaphore to 2 slots for the test."""
    monkeypatch.setattr(concurrency, "_semaphore", asyncio.Semaphore(2))


@pytest.mark.asyncio
async def test_third_run_waits_for_a_free_slot(two_slots):
    running = 0
    peak = 0
    release = asyncio.Event()

    async def fake_agent_run():
        nonlocal running, peak
        async with agent_slot():
            running += 1
            peak = max(peak, running)
            await release.wait()
            running -= 1

    tasks = [asyncio.create_task(fake_agent_run()) for _ in range(3)]
    await asyncio.sleep(0.05)  # let the first two occupy both slots

    assert running == 2  # third is queued, not running

    release.set()
    await asyncio.gather(*tasks)
    assert peak == 2  # the bound was never exceeded


@pytest.mark.asyncio
async def test_nested_runs_ride_the_parent_slot(monkeypatch):
    """A tool-invoked child run must not deadlock waiting on its parent's slot."""
    monkeypatch.setattr(concurrency, "_semaphore", asyncio.Semaphore(1))

    async def child_run():
        async with agent_slot():
            return "child done"

    async def parent_run():
        async with agent_slot():
            # Parent holds the only slot while its tool spawns a child run.
            return await child_run()

    result = await asyncio.wait_for(parent_run(), timeout=2.0)
    assert result == "child done"


@pytest.mark.asyncio
async def test_sibling_runs_still_contend_after_a_nested_run(two_slots):
    """Reentrancy is scoped to the execution context, not global state."""

    async def nested():
        async with agent_slot():
            async with agent_slot():
                pass

    await nested()

    # Both slots must be free again afterwards: two fresh runs proceed.
    async def plain():
        async with agent_slot():
            await asyncio.sleep(0.01)

    await asyncio.wait_for(asyncio.gather(plain(), plain()), timeout=2.0)


@pytest.mark.asyncio
async def test_slot_released_when_run_raises(two_slots):
    async def failing_run() -> None:
        async with agent_slot():
            raise RuntimeError("boom")

    with pytest.raises(RuntimeError):
        await failing_run()

    assert not concurrency._get_semaphore().locked()
    assert concurrency._holds_slot.get() is False
