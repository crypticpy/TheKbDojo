"""Typed error signaling for AI agent execution.

Both provider engines (``app.ai.engine`` and ``app.ai_azure.engine``) raise
:class:`AgentExecutionError` instead of smuggling error prose through
``AgentContent``. Callers catch it, mark async jobs ``FAILED`` (or return
HTTP 502 from synchronous endpoints), and log the structured fields.
"""

import logging


class AgentExecutionError(Exception):
    """An AI agent run failed.

    Attributes:
        message: User-safe summary, suitable for API responses and job errors.
        provider: Which engine raised the error (``"openai"`` or ``"azure"``).
        agent_name: Name of the agent that was running.
        detail: Technical detail for logs — never sent to clients.
        http_status: Status synchronous endpoints should respond with.
    """

    http_status = 502

    def __init__(
        self,
        message: str,
        *,
        provider: str,
        agent_name: str,
        detail: str = "",
    ) -> None:
        super().__init__(message)
        self.message = message
        self.provider = provider
        self.agent_name = agent_name
        self.detail = detail

    def to_payload(self) -> dict[str, str]:
        """Structured error payload for job records and API response bodies."""
        return {"error_class": type(self).__name__, "message": self.message}


class AgentTimeoutError(AgentExecutionError):
    """An agent run exceeded its execution ceiling (AGENT_RUN_TIMEOUT_S)."""

    http_status = 504


def log_agent_failure(
    log: logging.Logger,
    error: AgentExecutionError,
    *,
    job_id: str | None = None,
) -> None:
    """Emit the standard structured failure line used at every catch site.

    The stable ``agent_failure`` prefix lets log queries alert on failure
    rate regardless of which endpoint or job surfaced the error.
    """
    log.error(
        "agent_failure job_id=%s provider=%s agent=%s error_class=%s detail=%s",
        job_id,
        error.provider,
        error.agent_name,
        type(error).__name__,
        error.detail,
    )
