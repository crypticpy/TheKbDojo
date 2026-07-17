# backend/app/connectors/__init__.py
"""Pluggable external-context connectors (Stage 7 of the pilot plan).

Importing this package registers every built-in connector; the router
in :mod:`app.connectors.router` is mounted at ``/api/connectors``.
"""

from .base import (
    ConnectorError,
    ContextConnector,
    ContextDocument,
    ContextNote,
)

# Importing a connector module registers it (decorator side effect).
from .jira import JiraConnector
from .registry import available_connectors, get_connector, register_connector
from .servicenow import ServiceNowConnector

__all__ = [
    "ConnectorError",
    "ContextConnector",
    "ContextDocument",
    "ContextNote",
    "JiraConnector",
    "ServiceNowConnector",
    "available_connectors",
    "get_connector",
    "register_connector",
]
