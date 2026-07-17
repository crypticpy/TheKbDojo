# backend/app/connectors/security.py
"""SSRF guard for outbound connector requests (audit §E, non-negotiable).

Every URL a connector is about to call must pass :func:`ensure_url_allowed`:
HTTPS only, hostname required, no literal private/loopback/link-local/
reserved IPs, and the host must match the ``CONNECTORS_ALLOWED_HOSTS``
allowlist (exact name or ``*.suffix`` wildcard).
"""

import ipaddress
from urllib.parse import urlsplit

from .base import ConnectorSecurityError


def _host_matches(host: str, pattern: str) -> bool:
    """True if ``host`` matches an allowlist entry (exact or ``*.suffix``)."""
    if pattern.startswith("*."):
        suffix = pattern[1:]  # ".service-now.com"
        return host.endswith(suffix) and len(host) > len(suffix)
    return host == pattern


def ensure_url_allowed(url: str, allowed_hosts: tuple[str, ...]) -> None:
    """Validate an outbound URL against the connector security policy.

    Raises :class:`ConnectorSecurityError` with a client-safe message on
    any violation; returns None when the URL is acceptable.
    """
    parts = urlsplit(url)
    if parts.scheme != "https":
        raise ConnectorSecurityError("Connector URLs must use https.")
    host = (parts.hostname or "").lower()
    if not host:
        raise ConnectorSecurityError("Connector URL has no hostname.")

    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        address = None  # a DNS name, not an IP literal
    if address is not None and not address.is_global:
        raise ConnectorSecurityError("Connector URLs may not point at private addresses.")
    if host == "localhost" or host.endswith(".localhost"):
        raise ConnectorSecurityError("Connector URLs may not point at private addresses.")

    if not any(_host_matches(host, pattern) for pattern in allowed_hosts):
        raise ConnectorSecurityError(
            f"Host '{host}' is not in the connector allowlist (CONNECTORS_ALLOWED_HOSTS)."
        )
