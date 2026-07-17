# backend/app/core/concurrency.py
"""Admission control for agent execution.

One process-wide semaphore bounds how many agent runs execute
concurrently, so a burst of research fan-outs cannot exhaust provider
rate limits or event-loop capacity. Both engines acquire it at their
single choke point (``run_agent_task`` / ``run_azure_agent``), so every
caller inherits the bound without per-endpoint wiring.

Admission is *reentrant within an execution context*: an agent that
invokes another agent through a function tool (e.g. the
``advanced_web_search`` tool calling the standard research agent) rides
its parent's slot instead of acquiring a second one. The outer agent is
blocked while its tool runs, so one request chain is one unit of active
provider work — and without reentrancy, a full complement of outer runs
each waiting on a nested run would deadlock.

The bound is configured with the ``MAX_CONCURRENT_AGENT_RUNS`` env var
(default 8), read once at import.
"""

import asyncio
import logging
import os
import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from contextvars import ContextVar

logger = logging.getLogger(__name__)

MAX_CONCURRENT_AGENT_RUNS = int(os.getenv("MAX_CONCURRENT_AGENT_RUNS", "8"))

# Default ceiling for a single agent run, applied inside both engines
# after admission (queue wait does not count against it). Call sites
# that wrap runs in tighter asyncio.wait_for ceilings keep them.
AGENT_RUN_TIMEOUT_S = float(os.getenv("AGENT_RUN_TIMEOUT_S", "300"))

# Created lazily so the semaphore binds to the running event loop on
# first use (import happens before any loop exists; tests swap loops).
_semaphore: asyncio.Semaphore | None = None

_holds_slot: ContextVar[bool] = ContextVar("kbdojo_agent_slot_held", default=False)


def _get_semaphore() -> asyncio.Semaphore:
    global _semaphore
    if _semaphore is None:
        _semaphore = asyncio.Semaphore(MAX_CONCURRENT_AGENT_RUNS)
    return _semaphore


@asynccontextmanager
async def agent_slot() -> AsyncIterator[None]:
    """Admit one agent run, waiting if all slots are busy.

    Reentrant: if the current execution context already holds a slot
    (a nested agent run spawned from a tool call), yield immediately.
    """
    if _holds_slot.get():
        yield
        return

    semaphore = _get_semaphore()
    queued_at = time.monotonic() if semaphore.locked() else None
    if queued_at is not None:
        logger.info("All %d agent slots busy; queuing this run", MAX_CONCURRENT_AGENT_RUNS)

    async with semaphore:
        if queued_at is not None:
            logger.info("Agent run admitted after %.1fs in queue", time.monotonic() - queued_at)
        token = _holds_slot.set(True)
        try:
            yield
        finally:
            _holds_slot.reset(token)
