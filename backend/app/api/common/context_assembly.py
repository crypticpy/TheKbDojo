# backend/app/api/common/context_assembly.py
"""Server-side assembly of external context for AI job pipelines (WP-7.2).

A request may carry ``context_refs`` — pointers to external records a
connector should fetch into the prompt. Resolution happens *inside the
job* (never in the request handler) so connector credentials stay
server-side and any fetch failure surfaces as a truthful FAILED job
rather than research running on silently-missing context.

The single entry point, :func:`assemble_context`, folds the fetched
blocks onto the client-supplied ``context_text`` and hands the running
pipeline one string it already knows how to interpolate.
"""

import logging

from ...ai.errors import AgentExecutionError
from ...connectors.base import ConnectorError
from ...connectors.config import get_connectors_settings
from ...connectors.registry import get_connector
from ...models.ai_models import ContextRef

logger = logging.getLogger(__name__)

# The typed error carries provider/agent for the structured failure log;
# context assembly is not a real agent, so it names itself here.
_ASSEMBLY_PROVIDER = "connectors"
_ASSEMBLY_AGENT = "context_assembly"


async def assemble_context(
    context_text: str | None,
    context_refs: list[ContextRef] | None,
) -> str | None:
    """Resolve ``context_refs`` into text and fold it onto ``context_text``.

    No refs -> ``context_text`` is returned unchanged (identity fast path;
    ``None`` stays ``None``). With refs, each is fetched sequentially and
    appended as a delimited block; the client-supplied text (when truthy)
    leads, blocks join with a blank line.

    Any resolution problem raises :class:`AgentExecutionError` — the typed
    error :func:`spawn_job` converts into a user-safe FAILED job state — so
    the job fails fast and truthfully instead of running on missing context.
    """
    if not context_refs:
        return context_text

    settings = get_connectors_settings()
    if not settings.enabled:
        raise AgentExecutionError(
            "External context is disabled on this server.",
            provider=_ASSEMBLY_PROVIDER,
            agent_name=_ASSEMBLY_AGENT,
            detail="CONNECTORS_ENABLED is false but context_refs were supplied.",
        )

    blocks: list[str] = []
    if context_text:
        blocks.append(context_text)

    for ref in context_refs:
        try:
            connector = get_connector(ref.connector)
        except KeyError:
            raise AgentExecutionError(
                f"Context source '{ref.connector}' is not available on this server.",
                provider=_ASSEMBLY_PROVIDER,
                agent_name=_ASSEMBLY_AGENT,
                detail=f"Unknown connector '{ref.connector}'.",
            ) from None
        if not connector.is_configured():
            raise AgentExecutionError(
                f"Context source '{ref.connector}' is not available on this server.",
                provider=_ASSEMBLY_PROVIDER,
                agent_name=_ASSEMBLY_AGENT,
                detail=f"Connector '{ref.connector}' is not configured.",
            )
        try:
            document = await connector.fetch(ref.external_id, ref.kind)
        except ConnectorError as e:
            raise AgentExecutionError(
                f"Failed to fetch context '{ref.external_id}' from '{ref.connector}'.",
                provider=_ASSEMBLY_PROVIDER,
                agent_name=_ASSEMBLY_AGENT,
                detail=f"{type(e).__name__}: {e}",
            ) from e

        block: str = document.to_context_text(settings.context_max_chars)
        blocks.append(block)
        logger.info(
            "context_assembly resolved connector=%s kind=%s external_id=%s chars=%d",
            ref.connector,
            ref.kind,
            ref.external_id,
            len(block),
        )

    return "\n\n".join(blocks)
