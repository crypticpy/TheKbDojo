"""AI package: agents, engine, tools, and typed errors.

The canonical OpenAI clients are constructed in ``app.api.common.client``;
this module re-exposes the async accessor under the import path the tools
layer already uses.
"""

from openai import AsyncOpenAI

__all__ = ["get_openai_client"]


def get_openai_client() -> AsyncOpenAI:
    """Return the shared asynchronous OpenAI client.

    Delegates to the canonical accessor in ``app.api.common.client``
    (imported lazily to avoid a circular import at package-init time).
    """
    from ..api.common.client import get_async_openai_client

    return get_async_openai_client()
