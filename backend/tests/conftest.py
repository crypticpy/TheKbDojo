"""Shared fixtures for backend tests."""

import importlib
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

import pytest


def _reload_app():
    """Re-import the app so import-time construction sees the current env.

    The OpenAI client construction in ``app.api.common.client`` runs at import
    time. Parent routers accumulate ``include_router`` state across imports,
    so they are rebuilt innermost-first.
    """
    import app.api
    import app.api.common.client
    import app.main

    importlib.reload(app.api.common.client)
    importlib.reload(app.api)
    return importlib.reload(app.main).app


@pytest.fixture
def app_in_mode():
    """Build the FastAPI app under an explicit routing mode.

    Tests that depend on a routing mode must rebuild the app with the mode pinned
    instead of trusting the ambient ``USE_AZURE_AI`` value, which varies between
    machines. Restores the original wiring on teardown.
    """
    original = os.environ.get("USE_AZURE_AI")

    def _build(*, use_azure: bool):
        os.environ["USE_AZURE_AI"] = "true" if use_azure else "false"
        return _reload_app()

    yield _build

    if original is None:
        os.environ.pop("USE_AZURE_AI", None)
    else:
        os.environ["USE_AZURE_AI"] = original
    _reload_app()
