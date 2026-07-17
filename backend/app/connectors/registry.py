# backend/app/connectors/registry.py
"""Name → connector registry with cached instances and FastAPI deps.

Unlike the single-provider AI service factory, many connectors can be
active at once, so this is a mapping rather than a singleton: classes
register themselves with :func:`register_connector`, instances are built
lazily and cached per name, and :func:`connector_dependency` turns a
path parameter into a ready connector (or the right HTTP error).
"""

import logging

from fastapi import HTTPException

from .base import ContextConnector
from .config import get_connectors_settings

logger = logging.getLogger(__name__)

_classes: dict[str, type[ContextConnector]] = {}
_instances: dict[str, ContextConnector] = {}


def register_connector(cls: type[ContextConnector]) -> type[ContextConnector]:
    """Class decorator: add a connector to the registry under ``cls.name``."""
    _classes[cls.name] = cls
    logger.info("Registered connector '%s'", cls.name)
    return cls


def available_connectors() -> dict[str, type[ContextConnector]]:
    """All registered connector classes, keyed by name."""
    return dict(_classes)


def get_connector(name: str) -> ContextConnector:
    """Return the cached instance for a registered connector.

    Raises KeyError for unknown names — HTTP mapping belongs to
    :func:`connector_dependency`.
    """
    if name not in _instances:
        _instances[name] = _classes[name]()
    return _instances[name]


def reset_connectors() -> None:
    """Drop cached instances so config changes are picked up (test seam)."""
    _instances.clear()


def connector_dependency(name: str) -> ContextConnector:
    """FastAPI dependency: resolve ``{name}`` to a usable connector.

    404 for unknown names, 503 when connectors are disabled or the
    connector lacks server-side configuration.
    """
    if not get_connectors_settings().enabled:
        raise HTTPException(status_code=503, detail="Connectors are disabled on this server.")
    try:
        connector = get_connector(name)
    except KeyError:
        raise HTTPException(status_code=404, detail=f"Unknown connector '{name}'.") from None
    if not connector.is_configured():
        raise HTTPException(
            status_code=503,
            detail=f"Connector '{name}' is not configured on this server.",
        )
    return connector
