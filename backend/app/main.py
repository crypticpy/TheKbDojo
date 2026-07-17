"""FastAPI application entrypoint for the KB Dojo backend."""

import logging
import os
import platform
import sys
import time
from typing import Any

from dotenv import find_dotenv, load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.routing import APIRoute
from fastapi.staticfiles import StaticFiles
from starlette.routing import WebSocketRoute

from .api import router as api_router
from .api.common import client as openai_client
from .api.common.body_limit import BodyLimitMiddleware
from .api.uploads.images import MAX_UPLOAD_MB
from .cors import resolve_cors_origins

# Load environment variables from the nearest .env (searching upward)
# This allows using a single project-root .env for both backend and frontend.
load_dotenv(find_dotenv())

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="KB Dojo Backend",
    description="API services for the KB Dojo application (single container).",
    version="0.2.0",  # Version bump
)

# CORS middleware is required for WebSocket connections from browser
# Environment-specific CORS allowlist — fail-closed in production (see app/cors.py)
ENVIRONMENT = os.getenv("ENVIRONMENT", "development")
origins = resolve_cors_origins(ENVIRONMENT)
logger.info("Configuring CORS for origins: %s", origins)

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],  # Important for WebSocket headers
)

# Reject oversized request bodies with 413 before any parsing. The image
# upload route enforces its own MAX_UPLOAD_MB cap, so it gets a higher
# ceiling here (upload limit + 1 MB headroom for multipart framing).
app.add_middleware(
    BodyLimitMiddleware,
    path_overrides={"/api/ai/upload-image": (MAX_UPLOAD_MB + 1) * 1024 * 1024},
)

# --- Static Files ---
# Mount the 'uploads' directory to serve uploaded images under '/static/uploads/'
# Ensure the 'uploads' directory exists at the root of the backend project
app.mount("/static/uploads", StaticFiles(directory="uploads"), name="uploads")

# --- API Routers ---
# Important: We need to explicitly include WebSockets in the route registration
app.include_router(api_router, prefix="/api/ai", tags=["AI Features"])

# External-context connectors (Stage 7). Importing the package registers
# the built-in connectors; provider selection is per-name in the registry.
from .connectors.router import router as connectors_router

app.include_router(connectors_router, prefix="/api/connectors", tags=["Connectors"])


# Log all registered routes for debugging
@app.on_event("startup")
async def log_routes():
    """Log all registered routes including WebSockets."""
    routes_info: list[str] = []
    for route in app.routes:
        if isinstance(route, APIRoute):
            methods = sorted(route.methods or [])
            route_info = route.path
            if methods:
                route_info = f"{route_info} [{','.join(methods)}]"
            routes_info.append(route_info)
        elif isinstance(route, WebSocketRoute):
            routes_info.append(f"{route.path} [WebSocket]")

    logger.info("Registered routes: %s", routes_info)


# --- Root Endpoint & Health Check ---
@app.get("/", tags=["General"], include_in_schema=False)  # Hide from docs
async def read_root():
    """Return a simple status message for the root endpoint."""
    return {"message": "KB Dojo Backend is running."}


def _active_ai_provider_health() -> tuple[str, bool]:
    """Name and availability of the AI provider the factory would serve.

    The OpenAI provider's real dependency is the module-level client (read
    dynamically — tests patch it); other providers report their own
    configuration state. Never raises: /health must answer 200 even when
    the provider cannot be constructed.
    """
    from .services.ai_service_factory import get_ai_service

    try:
        service = get_ai_service()
    except Exception:
        return "unknown", False
    provider = service.get_service_name()
    if provider == "OpenAI":
        return provider, openai_client.OPENAI_CLIENT is not None
    return provider, service.is_configured()


@app.get("/health", tags=["Health"])
async def health_check():
    """
    Health check endpoint for Azure App Service health probes.
    Returns detailed health status including dependencies.
    """
    provider, ai_available = _active_ai_provider_health()
    checks: dict[str, str] = {
        "api": "ok",
        "ai_provider": f"{provider}: ok" if ai_available else f"{provider}: unavailable",
    }
    health_status: dict[str, Any] = {
        "status": "healthy",
        "timestamp": time.time(),
        "service": "kb-dojo-backend",
        "version": "0.2.0",
        "environment": ENVIRONMENT,
        "checks": checks,
        "system": {
            "python_version": sys.version,
            "platform": platform.platform(),
            "processor": platform.processor(),
        },
    }

    # An unavailable provider marks the service degraded but still returns
    # 200 (Azure considers non-200 as unhealthy).
    if not ai_available:
        health_status["status"] = "degraded"
        checks["ai_provider"] = f"{provider}: unavailable - AI features disabled"

    return health_status


# --- Application Startup/Shutdown Events ---
@app.on_event("startup")
async def startup_event():
    """Log startup diagnostics and verify configuration."""
    logger.info("KB Dojo Backend application starting up...")
    if not os.getenv("OPENAI_API_KEY"):
        logger.warning("OPENAI_API_KEY is not set. AI features will be unavailable.")

    # Backstop sweeper: evicts job records that never reached a terminal
    # state (terminal jobs clean themselves up via TTL in the registry).
    from .api.common.job_registry import registry

    registry.start_sweeper()
    logger.info("Job registry sweeper started.")

    # Uploaded images are kept for UPLOAD_RETENTION_DAYS, then swept.
    from .api.uploads.images import start_retention_sweeper

    start_retention_sweeper()
    logger.info("Upload retention sweeper started.")
    logger.info("Startup complete.")


@app.on_event("shutdown")
async def shutdown_event():
    """Drain in-flight jobs before the process exits (Stage 6, Option 1).

    Job state is process-local, so anything still running dies with the
    process. The drain gives in-flight jobs a bounded window to finish,
    then marks survivors ``interrupted`` so reconnecting/polling clients
    see a terminal, truthful status instead of an infinite spinner.
    """
    logger.info("KB Dojo Backend application shutting down...")
    from .api.common.job_registry import registry

    interrupted = await registry.drain()
    if interrupted:
        logger.warning("Shutdown drain interrupted %d in-flight job(s)", interrupted)
    logger.info("Shutdown complete.")
