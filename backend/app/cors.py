# backend/app/cors.py
"""CORS origin resolution, fail-closed in production (WP-2.8).

Development gets the usual localhost origins. Production allows only
origins configured explicitly (``FRONTEND_URL``, Azure App Service's
``WEBSITE_HOSTNAME``, ``ADDITIONAL_ORIGINS``); if none resolve, the
result is an **empty list** — refusing all cross-origin requests — and
a critical log line, never a wildcard alongside credentials.
"""

import logging
import os

logger = logging.getLogger(__name__)


def resolve_cors_origins(environment: str | None = None) -> list[str]:
    """Return the CORS allowlist for the given (or ambient) environment."""
    env = environment if environment is not None else os.getenv("ENVIRONMENT", "development")
    if env != "production":
        return _development_origins()
    return _production_origins()


def _development_origins() -> list[str]:
    host = os.getenv("HOST", "localhost")
    return [
        "http://localhost:3000",
        "http://localhost:8000",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:8000",
        f"http://{host}:3000",
        f"http://{host}:8000",
        # WebSocket protocol variants for development
        "ws://localhost:3000",
        "ws://localhost:8000",
        "ws://127.0.0.1:3000",
        "ws://127.0.0.1:8000",
    ]


def _production_origins() -> list[str]:
    origins: list[str] = []

    if frontend_url := os.getenv("FRONTEND_URL"):
        origins.append(frontend_url)
        # Also allow the WebSocket variant if it's HTTPS
        if frontend_url.startswith("https://"):
            origins.append(frontend_url.replace("https://", "wss://"))

    # Azure App Service: automatically allow the Azure hostname
    if azure_hostname := os.getenv("WEBSITE_HOSTNAME"):
        origins.extend([f"https://{azure_hostname}", f"wss://{azure_hostname}"])

    if additional := os.getenv("ADDITIONAL_ORIGINS"):
        origins.extend(origin.strip() for origin in additional.split(",") if origin.strip())

    if not origins:
        logger.critical(
            "No CORS origins configured for production — refusing all cross-origin "
            "requests. Set FRONTEND_URL (and/or ADDITIONAL_ORIGINS) to fix this."
        )

    return origins
