# backend/app/connectors/config.py
"""Environment-driven configuration for the connectors package.

Follows the ``AzureConfig`` pattern: plain dataclasses loaded from env
vars at call time (so tests can monkeypatch the environment), namespaced
per connector (``SERVICENOW_*``) with a package-wide ``CONNECTORS_*``
policy layer.

Security posture (audit §E): the instance URL comes from **server
config only** — clients never supply it — and every outbound URL must
pass the host allowlist in :mod:`app.connectors.security`.
"""

import os
from dataclasses import dataclass

#: Default host allowlist when CONNECTORS_ALLOWED_HOSTS is unset.
DEFAULT_ALLOWED_HOSTS = ("*.service-now.com", "*.atlassian.net")


@dataclass(frozen=True)
class ConnectorsSettings:
    """Package-wide connector policy."""

    enabled: bool
    allowed_hosts: tuple[str, ...]
    context_max_chars: int


def get_connectors_settings() -> ConnectorsSettings:
    """Load the package-wide settings from the environment."""
    hosts_raw = os.getenv("CONNECTORS_ALLOWED_HOSTS", "")
    hosts = tuple(h.strip().lower() for h in hosts_raw.split(",") if h.strip())
    return ConnectorsSettings(
        enabled=os.getenv("CONNECTORS_ENABLED", "true").lower() == "true",
        allowed_hosts=hosts or DEFAULT_ALLOWED_HOSTS,
        context_max_chars=int(os.getenv("CONNECTOR_CONTEXT_MAX_CHARS", "20000")),
    )


@dataclass(frozen=True)
class ServiceNowConfig:
    """Server-side ServiceNow connection settings.

    ``username``/``password`` are always required — ServiceNow's OAuth
    password grant needs them too, alongside ``client_id``/``client_secret``
    when ``auth_method == "oauth"``.
    """

    instance_url: str
    username: str
    password: str
    timeout_s: float
    max_notes: int
    auth_method: str
    client_id: str
    client_secret: str
    allow_write: bool
    kb_base: str


def get_servicenow_config() -> ServiceNowConfig | None:
    """Load ServiceNow settings, or None when not configured.

    Unconfigured is a normal state — the connector then reports
    ``configured: false`` and its endpoints answer 503.
    """
    instance_url = os.getenv("SERVICENOW_INSTANCE_URL", "").strip().rstrip("/")
    username = os.getenv("SERVICENOW_USERNAME", "")
    password = os.getenv("SERVICENOW_PASSWORD", "")
    auth_method = os.getenv("SERVICENOW_AUTH", "basic").strip().lower()
    client_id = os.getenv("SERVICENOW_CLIENT_ID", "")
    client_secret = os.getenv("SERVICENOW_CLIENT_SECRET", "")
    if not (instance_url and username and password):
        return None
    if auth_method == "oauth" and not (client_id and client_secret):
        return None
    return ServiceNowConfig(
        instance_url=instance_url,
        username=username,
        password=password,
        timeout_s=float(os.getenv("SERVICENOW_TIMEOUT_S", "15")),
        max_notes=int(os.getenv("SERVICENOW_MAX_NOTES", "50")),
        auth_method=auth_method,
        client_id=client_id,
        client_secret=client_secret,
        allow_write=os.getenv("SERVICENOW_ALLOW_WRITE", "false").strip().lower() == "true",
        kb_base=os.getenv("SERVICENOW_KB_BASE", ""),
    )


@dataclass(frozen=True)
class JiraConfig:
    """Server-side Jira Cloud connection settings (HTTP Basic: email + API token)."""

    instance_url: str
    email: str
    api_token: str
    timeout_s: float
    max_comments: int


def get_jira_config() -> JiraConfig | None:
    """Load Jira settings, or None when not configured.

    Unconfigured is a normal state — the connector then reports
    ``configured: false`` and its endpoints answer 503.
    """
    instance_url = os.getenv("JIRA_INSTANCE_URL", "").strip().rstrip("/")
    email = os.getenv("JIRA_EMAIL", "")
    api_token = os.getenv("JIRA_API_TOKEN", "")
    if not (instance_url and email and api_token):
        return None
    return JiraConfig(
        instance_url=instance_url,
        email=email,
        api_token=api_token,
        timeout_s=float(os.getenv("JIRA_TIMEOUT_S", "15")),
        max_comments=int(os.getenv("JIRA_MAX_COMMENTS", "50")),
    )
