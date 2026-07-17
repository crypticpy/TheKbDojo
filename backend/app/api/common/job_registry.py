# backend/app/api/common/job_registry.py
"""Shared registry for async jobs and their WebSocket subscribers.

One place owns what the bare module dicts used to: job records, the
sockets watching each job, terminal-state cleanup, and the background
tasks that run jobs. Storage sits behind the minimal :class:`JobStore`
seam so a Redis-backed store can drop in later without touching call
sites (Stage 6 of the pilot-readiness plan).

Key behaviors:

- Multiple sockets may watch one job (``attach``/``detach``/``broadcast``)
  — a second browser tab no longer evicts the first.
- Cleanup is scheduled when a job reaches a terminal state, never on
  WebSocket disconnect, so poll-only clients keep their results.
- A periodic sweeper evicts anything stale by ``updated_at`` as a
  backstop for jobs that never reached a terminal state.
- :func:`spawn_job` runs a job coroutine with a strong task reference and
  marks the job FAILED (WP-1.1 semantics) if the coroutine escapes with
  an exception or times out.
"""

import asyncio
import logging
import os
import time
from collections.abc import Coroutine
from typing import Any, Protocol

from ...ai.errors import AgentExecutionError, log_agent_failure
from ...models.ai_models import ResearchJobStatus

logger = logging.getLogger(__name__)

TERMINAL_STATUSES = frozenset(
    {
        ResearchJobStatus.COMPLETED,
        ResearchJobStatus.FAILED,
        ResearchJobStatus.CANCELLED,
        ResearchJobStatus.INTERRUPTED,
    }
)

SUCCESS_TTL_S = int(os.getenv("JOB_RESULT_TTL_S", "1800"))
FAILURE_TTL_S = int(os.getenv("JOB_FAILURE_TTL_S", "300"))
SWEEP_INTERVAL_S = int(os.getenv("JOB_SWEEP_INTERVAL_S", "300"))
SWEEP_MAX_AGE_S = int(os.getenv("JOB_SWEEP_MAX_AGE_S", str(4 * 3600)))
DRAIN_WINDOW_S = float(os.getenv("JOB_DRAIN_WINDOW_S", "10"))

INTERRUPTED_PROGRESS = "Job interrupted by a server restart"
INTERRUPTED_MESSAGE = "The server restarted while this job was running. Please rerun it."


class SocketLike(Protocol):
    """Anything that can receive job updates as JSON."""

    async def send_json(self, data: dict[str, Any]) -> None: ...


class JobStore(Protocol):
    """Minimal storage seam; a Redis store becomes a drop-in here."""

    def get(self, job_id: str) -> dict[str, Any] | None: ...

    def put(self, job_id: str, record: dict[str, Any]) -> None: ...

    def delete(self, job_id: str) -> None: ...

    def ids(self) -> list[str]: ...


class InMemoryJobStore(dict[str, dict[str, Any]]):
    """Dict-backed store.

    Subclassing ``dict`` keeps the legacy module-level aliases
    (``research_jobs``, ``rootcause_jobs``) working unchanged during the
    migration: they *are* this store, so there is a single source of truth.
    """

    def put(self, job_id: str, record: dict[str, Any]) -> None:
        self[job_id] = record

    def delete(self, job_id: str) -> None:
        self.pop(job_id, None)

    def ids(self) -> list[str]:
        return list(self)


class JobRegistry:
    """Owns job records, their subscribers, and their lifecycles."""

    def __init__(
        self,
        store: JobStore | None = None,
        *,
        success_ttl_s: int = SUCCESS_TTL_S,
        failure_ttl_s: int = FAILURE_TTL_S,
    ) -> None:
        self.store: JobStore = store if store is not None else InMemoryJobStore()
        self._sockets: dict[str, set[SocketLike]] = {}
        self._tasks: set[asyncio.Task[Any]] = set()
        self._job_tasks: dict[str, asyncio.Task[Any]] = {}
        self._cleanups_scheduled: set[str] = set()
        self._success_ttl_s = success_ttl_s
        self._failure_ttl_s = failure_ttl_s
        #: True once a shutdown drain has begun; new jobs are refused.
        self.draining = False

    # --- Job records ---

    def create(self, job_id: str, kind: str, **fields: Any) -> dict[str, Any]:
        """Create and store a new job record with timestamps."""
        now = time.time()
        record = {"job_id": job_id, "kind": kind, "created_at": now, "updated_at": now, **fields}
        self.store.put(job_id, record)
        return record

    def get(self, job_id: str) -> dict[str, Any] | None:
        return self.store.get(job_id)

    def update(self, job_id: str, **fields: Any) -> dict[str, Any] | None:
        """Merge fields into a job record, stamping ``updated_at``.

        Returns the updated record, or None if the job does not exist.
        """
        record = self.store.get(job_id)
        if record is None:
            return None
        record.update(fields)
        record["updated_at"] = time.time()
        self.store.put(job_id, record)
        return record

    def set_terminal(
        self,
        job_id: str,
        status: ResearchJobStatus,
        *,
        progress: str | None = None,
        result: dict[str, Any] | None = None,
        error: str | None = None,
    ) -> dict[str, Any] | None:
        """Mark a job COMPLETED/FAILED and schedule its cleanup."""
        fields: dict[str, Any] = {"status": status}
        if progress is not None:
            fields["progress"] = progress
        if result is not None:
            fields["result"] = result
        if error is not None:
            fields["error"] = error
        record = self.update(job_id, **fields)
        if record is not None:
            succeeded = status == ResearchJobStatus.COMPLETED
            self.schedule_cleanup(job_id, self._success_ttl_s if succeeded else self._failure_ttl_s)
        return record

    async def cancel(self, job_id: str) -> dict[str, Any] | None:
        """Cancel a running job: stop its task, mark CANCELLED, notify watchers.

        Returns the updated record, or None if the job does not exist or
        has already reached a terminal state (nothing left to cancel).
        """
        record = self.get(job_id)
        if record is None or record.get("status") in TERMINAL_STATUSES:
            return None
        task = self._job_tasks.get(job_id)
        if task is not None and not task.done():
            task.cancel()
        record = self.set_terminal(
            job_id, ResearchJobStatus.CANCELLED, progress="Cancelled by user"
        )
        await self.broadcast(
            job_id,
            {
                "job_id": job_id,
                "status": ResearchJobStatus.CANCELLED,
                "progress": "Cancelled by user",
            },
        )
        return record

    async def interrupt(self, job_id: str) -> dict[str, Any] | None:
        """Mark a non-terminal job INTERRUPTED and notify watchers.

        Used by the shutdown drain (Stage 6): the job's work is lost with
        the process, so reconnecting/polling clients must see a terminal,
        truthful status instead of a silent void.
        """
        record = self.get(job_id)
        if record is None or record.get("status") in TERMINAL_STATUSES:
            return None
        record = self.set_terminal(
            job_id,
            ResearchJobStatus.INTERRUPTED,
            progress=INTERRUPTED_PROGRESS,
            error=INTERRUPTED_MESSAGE,
        )
        await self.broadcast(
            job_id,
            {
                "job_id": job_id,
                "status": ResearchJobStatus.INTERRUPTED,
                "progress": INTERRUPTED_PROGRESS,
                "error": INTERRUPTED_MESSAGE,
            },
        )
        return record

    async def drain(self, timeout_s: float = DRAIN_WINDOW_S) -> int:
        """Graceful-shutdown drain (Stage 6, Option 1).

        Refuses new jobs, gives in-flight job tasks a bounded window to
        finish, then marks the survivors INTERRUPTED (and cancels their
        tasks) so clients get a terminal status instead of an infinite
        spinner. Returns the number of jobs interrupted.
        """
        self.draining = True
        pending = [task for task in self._job_tasks.values() if not task.done()]
        if pending:
            logger.info("Draining %d in-flight job(s) for up to %.0fs", len(pending), timeout_s)
            await asyncio.wait(pending, timeout=timeout_s)
        interrupted = 0
        for job_id, task in list(self._job_tasks.items()):
            if task.done():
                continue
            await self.interrupt(job_id)
            task.cancel()
            interrupted += 1
        if interrupted:
            logger.warning("Interrupted %d job(s) that outlived the drain window", interrupted)
        return interrupted

    # --- Sockets ---

    def attach(self, job_id: str, socket: SocketLike) -> None:
        """Subscribe a socket to a job's updates (many sockets per job)."""
        self._sockets.setdefault(job_id, set()).add(socket)

    def detach(self, job_id: str, socket: SocketLike) -> None:
        """Unsubscribe one socket, leaving any others in place."""
        watchers = self._sockets.get(job_id)
        if watchers is None:
            return
        watchers.discard(socket)
        if not watchers:
            del self._sockets[job_id]

    def sockets(self, job_id: str) -> tuple[SocketLike, ...]:
        return tuple(self._sockets.get(job_id, ()))

    async def broadcast(self, job_id: str, message: dict[str, Any]) -> int:
        """Send a message to every socket watching a job.

        Per-socket failures are tolerated: a dead socket is detached and
        the rest still receive the message. A send that collides with a
        concurrent writer ("cannot call 'send' while another coroutine")
        gets one retry before the socket is dropped.

        Returns the number of sockets that received the message.
        """
        delivered = 0
        for socket in self.sockets(job_id):
            try:
                await socket.send_json(message)
                delivered += 1
            except RuntimeError as e:
                if "cannot call 'send' while another coroutine" in str(e):
                    await asyncio.sleep(0.5)
                    try:
                        await socket.send_json(message)
                        delivered += 1
                        continue
                    except Exception as retry_error:  # any send failure detaches
                        e = RuntimeError(str(retry_error))
                logger.warning("[%s] Dropping dead socket after send failure: %s", job_id, e)
                self.detach(job_id, socket)
            except Exception as e:  # any send failure detaches
                logger.warning("[%s] Dropping dead socket after send failure: %s", job_id, e)
                self.detach(job_id, socket)
        return delivered

    # --- Lifecycle ---

    def schedule_cleanup(self, job_id: str, delay_s: int) -> None:
        """Remove the job record after a delay. Idempotent per job."""
        if job_id in self._cleanups_scheduled:
            return
        self._cleanups_scheduled.add(job_id)
        self._hold(asyncio.create_task(self._expire(job_id, delay_s)))

    async def _expire(self, job_id: str, delay_s: int) -> None:
        try:
            await asyncio.sleep(delay_s)
            logger.info("[%s] Cleaning up job record after %ds TTL", job_id, delay_s)
            self.store.delete(job_id)
        finally:
            self._cleanups_scheduled.discard(job_id)

    async def sweep(self, max_age_s: int = SWEEP_MAX_AGE_S) -> int:
        """Evict records whose ``updated_at`` is older than ``max_age_s``."""
        cutoff = time.time() - max_age_s
        stale = [
            job_id
            for job_id in self.store.ids()
            if (record := self.store.get(job_id)) is not None
            and record.get("updated_at", 0) < cutoff
        ]
        for job_id in stale:
            logger.info("[%s] Sweeping stale job record", job_id)
            self.store.delete(job_id)
        return len(stale)

    def start_sweeper(
        self, interval_s: int = SWEEP_INTERVAL_S, max_age_s: int = SWEEP_MAX_AGE_S
    ) -> asyncio.Task[Any]:
        """Start the periodic staleness sweeper (call once on app startup)."""

        async def _sweeper_loop() -> None:
            while True:
                await asyncio.sleep(interval_s)
                try:
                    await self.sweep(max_age_s)
                except Exception:  # the sweeper must never die
                    logger.exception("Job sweeper iteration failed")

        task = asyncio.create_task(_sweeper_loop())
        self._hold(task)
        return task

    def _hold(self, task: asyncio.Task[Any]) -> asyncio.Task[Any]:
        """Keep a strong reference to a task until it finishes."""
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)
        return task

    def bind_task(self, job_id: str, task: asyncio.Task[Any]) -> asyncio.Task[Any]:
        """Hold a job's task and index it by job id so it can be cancelled."""
        self._job_tasks[job_id] = task

        def _release(done: asyncio.Task[Any]) -> None:
            if self._job_tasks.get(job_id) is done:
                del self._job_tasks[job_id]

        task.add_done_callback(_release)
        return self._hold(task)


# The process-wide registry. ``job_store`` is exported separately so the
# legacy module-level dict names can alias it during the migration.
job_store = InMemoryJobStore()
registry = JobRegistry(job_store)

PREVIEW_CHARS = 200


def input_preview(text: str | None, limit: int = PREVIEW_CHARS) -> str | None:
    """Bounded excerpt of a request input, for storing in a job record.

    Job records live in process memory for the job's lifetime plus its
    TTL; the running task already holds the full input as an argument,
    so records keep only enough of it to identify the job in the UI.
    """
    if text is None or len(text) <= limit:
        return text
    return text[:limit] + "…"


def spawn_job(
    job_id: str,
    coro: Coroutine[Any, Any, Any],
    *,
    timeout: float | None = None,
    job_registry: JobRegistry | None = None,
) -> asyncio.Task[Any]:
    """Run a job coroutine in the background with failure backstops.

    The task is strongly referenced (asyncio only keeps weak ones, so an
    unreferenced background job can be garbage-collected mid-run) and
    indexed by ``job_id`` so :meth:`JobRegistry.cancel` can stop it. If the
    coroutine escapes with an exception — or exceeds ``timeout`` — the job
    is marked FAILED with a user-safe message and watchers are notified.
    Jobs that already reached a terminal state are left untouched;
    cancellation propagates untouched so ``cancel`` owns the CANCELLED
    status. During a shutdown drain the coroutine is not started at all —
    the job is immediately marked INTERRUPTED.
    """
    reg = job_registry if job_registry is not None else registry

    if reg.draining:
        logger.warning("[%s] Refusing new job during shutdown drain", job_id)
        coro.close()
        return reg.bind_task(job_id, asyncio.create_task(reg.interrupt(job_id)))

    async def _run() -> None:
        try:
            if timeout is not None:
                await asyncio.wait_for(coro, timeout)
            else:
                await coro
        except AgentExecutionError as e:
            log_agent_failure(logger, e, job_id=job_id)
            await _fail(reg, job_id, e.message)
        except TimeoutError:
            logger.error("[%s] Job exceeded its %ss ceiling", job_id, timeout)
            await _fail(reg, job_id, f"The job timed out after {int(timeout or 0)} seconds.")
        except Exception:
            logger.exception("[%s] Job task escaped with an unexpected error", job_id)
            await _fail(reg, job_id, "The job failed unexpectedly. Please try again.")

    return reg.bind_task(job_id, asyncio.create_task(_run()))


async def _fail(reg: JobRegistry, job_id: str, message: str) -> None:
    """Backstop: mark a non-terminal job FAILED and notify watchers."""
    record = reg.get(job_id)
    if record is None or record.get("status") in TERMINAL_STATUSES:
        return
    reg.set_terminal(job_id, ResearchJobStatus.FAILED, progress="Job failed", error=message)
    await reg.broadcast(
        job_id,
        {
            "job_id": job_id,
            "status": ResearchJobStatus.FAILED,
            "progress": "Job failed",
            "error": message,
        },
    )
