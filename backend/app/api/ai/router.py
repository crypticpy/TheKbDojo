# backend/app/api/ai/router.py
"""Smart AI Service Router (WP-5.2: aggregator).

One provider-agnostic route set: every endpoint dispatches through the
AI service factory, so provider selection lives there — never in
routing. The endpoints themselves are grouped by concern:

- ``health``      — service health, info, model metadata
- ``sync_ops``    — request/response operations (improve, rewrite,
                    one-shot research and analysis)
- ``agents``      — named-agent passthrough (sync + streaming WS)
- ``jobs``        — async job creation, status, and lifecycle
- ``websockets``  — watch-only job sockets
"""

from fastapi import APIRouter

from .agents import router as agents_router
from .health import router as health_router
from .jobs import router as jobs_router
from .sync_ops import router as sync_ops_router
from .websockets import router as websockets_router

# Create router (no prefix; app mounts at /api/ai)
router = APIRouter()
router.include_router(health_router)
router.include_router(sync_ops_router)
router.include_router(agents_router)
router.include_router(jobs_router)
router.include_router(websockets_router)
