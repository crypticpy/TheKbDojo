"""
Smart AI Router

Routes requests to the appropriate AI service (OpenAI or Azure) based on
configuration. The public ``router`` combines the smart router's own
endpoints with the legacy-path parity surface (WP-3.1) so both routing
modes serve every path the frontend calls.
"""

from fastapi import APIRouter

from .parity import router as parity_router
from .parity_rootcause import router as rootcause_parity_router
from .router import router as smart_router

# A fresh APIRouter (rather than including parity into smart_router in
# place) keeps each module's router pristine under test re-imports.
router = APIRouter()
router.include_router(smart_router)
router.include_router(parity_router)
router.include_router(rootcause_parity_router)

__all__ = ["router"]
