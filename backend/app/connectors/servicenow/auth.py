# backend/app/connectors/servicenow/auth.py
"""Pluggable ServiceNow auth strategies: HTTP Basic and OAuth 2.0 password grant.

``SERVICENOW_AUTH`` selects the strategy (default ``basic``). Both strategies
expose the same ``headers()``/``invalidate()`` seam so
:class:`~app.connectors.servicenow.connector.ServiceNowConnector` can treat
them interchangeably — including on a 401, where it invalidates the cache
and retries once.

OAuth token requests go through the same SSRF guard as every other
outbound connector call, cache the access token with a 60s expiry skew,
and prefer the refresh grant over re-sending the password when a cached
refresh token is available.
"""

import base64
import logging
import time
from typing import Any, Protocol

import httpx

from ..base import ConnectorUpstreamError
from ..config import ServiceNowConfig, get_connectors_settings
from ..security import ensure_url_allowed

logger = logging.getLogger(__name__)

#: Seconds shaved off the reported expiry so a token is never used right
#: as it lapses (clock skew + in-flight request time).
TOKEN_SKEW_S = 60


def _now() -> float:
    """Wall-clock seconds; a seam tests can monkeypatch for expiry cases."""
    return time.time()


class AuthStrategy(Protocol):
    """What the connector needs from an auth strategy."""

    async def headers(self) -> dict[str, str]:
        pass

    def invalidate(self) -> None:
        pass


class BasicAuthStrategy:
    """HTTP Basic auth from the configured username/password."""

    def __init__(self, config: ServiceNowConfig) -> None:
        self._config = config

    async def headers(self) -> dict[str, str]:
        token = base64.b64encode(
            f"{self._config.username}:{self._config.password}".encode()
        ).decode()
        return {"Authorization": f"Basic {token}", "Accept": "application/json"}

    def invalidate(self) -> None:
        """No-op: there is no cached token to drop."""


class OAuthStrategy:
    """OAuth 2.0 password-grant auth with cached, refreshable access tokens."""

    def __init__(
        self, config: ServiceNowConfig, transport: httpx.AsyncBaseTransport | None = None
    ) -> None:
        self._config = config
        self._transport = transport
        self._access_token: str | None = None
        self._refresh_token: str | None = None
        self._expires_at: float = 0.0

    def invalidate(self) -> None:
        self._access_token = None
        self._expires_at = 0.0

    async def headers(self) -> dict[str, str]:
        token = await self._get_token()
        return {"Authorization": f"Bearer {token}", "Accept": "application/json"}

    async def _get_token(self) -> str:
        if self._access_token is not None and _now() < self._expires_at:
            return self._access_token
        if self._refresh_token is not None:
            try:
                return await self._request_token(grant_type="refresh_token")
            except ConnectorUpstreamError:
                logger.warning("ServiceNow OAuth refresh failed; falling back to password grant.")
        return await self._request_token(grant_type="password")

    async def _request_token(self, *, grant_type: str) -> str:
        config = self._config
        url = f"{config.instance_url}/oauth_token.do"
        ensure_url_allowed(url, get_connectors_settings().allowed_hosts)

        form: dict[str, str] = {
            "grant_type": grant_type,
            "client_id": config.client_id,
            "client_secret": config.client_secret,
        }
        if grant_type == "refresh_token":
            form["refresh_token"] = self._refresh_token or ""
        else:
            form["username"] = config.username
            form["password"] = config.password

        async with httpx.AsyncClient(timeout=config.timeout_s, transport=self._transport) as client:
            try:
                response = await client.post(url, data=form, headers={"Accept": "application/json"})
            except httpx.HTTPError as e:
                raise ConnectorUpstreamError("ServiceNow OAuth token request failed.") from e

        if response.status_code >= 400:
            raise ConnectorUpstreamError(
                f"ServiceNow OAuth token request failed (HTTP {response.status_code}).",
                status_code=response.status_code,
            )

        try:
            payload: dict[str, Any] = response.json()
            access_token = str(payload["access_token"])
            expires_in = int(payload.get("expires_in", 0))
        except (ValueError, KeyError, TypeError) as e:
            raise ConnectorUpstreamError("ServiceNow OAuth token response was malformed.") from e

        self._access_token = access_token
        self._refresh_token = payload.get("refresh_token") or self._refresh_token
        self._expires_at = _now() + expires_in - TOKEN_SKEW_S
        return access_token


def build_auth_strategy(
    config: ServiceNowConfig, transport: httpx.AsyncBaseTransport | None = None
) -> AuthStrategy:
    """Select the auth strategy named by ``config.auth_method``."""
    if config.auth_method == "oauth":
        return OAuthStrategy(config, transport)
    return BasicAuthStrategy(config)
