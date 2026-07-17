"""
Main API router for the KB Dojo backend.

One provider-agnostic route set (WP-3.2): the smart AI router dispatches
every request through the AI service factory, so routing and provider
selection are orthogonal — `USE_AZURE_AI`/`AI_PROVIDER` are read by the
factory at request time, never here.

The legacy routers (``responses/``, ``research/``, ``agents/``) were
deleted in WP-5.2 after one release running smart-router-always; their
still-live pieces moved into ``api/ai/`` submodules.
"""

import logging

from fastapi import APIRouter

# Smart AI router (provider-agnostic; dispatches via AI service factory)
from .ai import router as ai_router
from .uploads import router as uploads_router
from .uploads.images import router as images_router

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

router = APIRouter()

# Uploads (non-AI functionality)
uploads_router.include_router(images_router)
router.include_router(uploads_router)

# All AI endpoints, both smart-router names and legacy-path parity surface
router.include_router(ai_router)

logger.info("API router configured: smart AI router + uploads (provider-agnostic)")
