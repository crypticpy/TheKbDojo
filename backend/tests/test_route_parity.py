# backend/tests/test_route_parity.py
"""Route-parity contract between the frontend and both routing modes (WP-3.1).

``FRONTEND_CONTRACT`` is the checked-in list of every backend path the
frontend calls, extracted from ``frontend/src/components/KBEditor/utils/
api.ts``, ``frontend/src/services/jobWebSocket.ts``, and the hooks that
feed them. The app must resolve every entry in BOTH routing modes —
if either mode drops a frontend-called path, this test fails.

When the frontend gains or loses an API call, update the list in the
same change.
"""

import pytest
from starlette.routing import Match

# (method, path) — "WS" for WebSockets; path params normalized to {p}.
FRONTEND_CONTRACT = [
    # Sync AI actions (callAIApi / apiCall in useAPIActions, useIncidentOperations)
    ("POST", "/api/ai/improve"),
    ("POST", "/api/ai/research"),
    ("POST", "/api/ai/agent-action"),
    ("POST", "/api/ai/analyzeLog"),
    # Async job launches (utils/api.ts)
    ("POST", "/api/ai/async-improve"),
    ("POST", "/api/ai/async-dual-improve"),
    ("POST", "/api/ai/async-log-analysis"),
    ("POST", "/api/ai/async-research"),
    ("POST", "/api/ai/async-full-document-review"),
    ("POST", "/api/ai/kb-it"),
    ("POST", "/api/ai/rootcause/rootcause-analyze"),
    # Job status polling (utils/api.ts getJobStatus)
    ("GET", "/api/ai/kb-it/{p}"),
    ("GET", "/api/ai/research-status/{p}"),
    ("GET", "/api/ai/rootcause/rootcause-status/{p}"),
    # Job cancellation (utils/api.ts cancelResearchJob)
    ("POST", "/api/ai/jobs/{p}/cancel"),
    # Uploads (utils/api.ts uploadImage)
    ("POST", "/api/ai/upload-image"),
    # Job WebSockets (jobWebSocket.ts)
    ("WS", "/api/ai/ws/research/{p}"),
    ("WS", "/api/ai/ws/review/{p}"),
    ("WS", "/api/ai/ws/kbit/{p}"),
    ("WS", "/api/ai/rootcause/ws/rootcause/{p}"),
    # External-context connectors (incident/utils/connectorApi.ts)
    ("POST", "/api/connectors/{p}/fetch"),
    ("POST", "/api/connectors/{p}/search"),  # (incident/utils/connectorApi.ts)
    ("POST", "/api/connectors/{p}/write"),  # (incident/utils/connectorApi.ts) publish to KB
]


def _resolves(app, method: str, path: str) -> bool:
    """True if the app's router fully matches the given request shape.

    Uses each route's own ``matches()`` (the real resolution logic), so
    it works regardless of how ``include_router`` nests or defers routes.
    """
    concrete = path.replace("{p}", "parity-test-id")
    scope: dict = {
        "type": "websocket" if method == "WS" else "http",
        "path": concrete,
        "root_path": "",
        "headers": [],
        "query_string": b"",
        "path_params": {},
    }
    if method != "WS":
        scope["method"] = method
    return any(route.matches(scope)[0] == Match.FULL for route in app.router.routes)


@pytest.mark.parametrize("use_azure", [False, True], ids=["openai-mode", "azure-mode"])
def test_every_frontend_called_path_resolves(app_in_mode, use_azure):
    app = app_in_mode(use_azure=use_azure)

    missing = [
        (method, path) for method, path in FRONTEND_CONTRACT if not _resolves(app, method, path)
    ]

    assert not missing, (
        f"{'Azure' if use_azure else 'OpenAI'} routing mode is missing "
        f"frontend-called routes: {missing}"
    )
