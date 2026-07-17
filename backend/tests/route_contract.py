"""The WebSocket paths the frontend connects to (see frontend/src/services/jobWebSocket.ts).

This is the routing contract between the frontend and the backend: every path listed
here must be routable by the backend app. Today the integration tests assert it for
the legacy (OpenAI) routing mode; it will grow into the full route-parity contract
covering both provider modes once the smart router reaches endpoint parity.
"""

from starlette.routing import Match

FRONTEND_WS_PATHS = (
    "/api/ai/ws/research/{job_id}",
    "/api/ai/ws/kbit/{job_id}",
    "/api/ai/ws/review/{job_id}",
    "/api/ai/rootcause/ws/rootcause/{job_id}",
)


def is_ws_routable(app, path: str) -> bool:
    """Return True if the app routes a WebSocket connection for ``path``.

    Routing is checked via the Starlette matching protocol rather than by scanning
    ``route.path`` strings: FastAPI includes routers lazily (``_IncludedRouter``),
    so nested routes never appear as flat paths on ``app.routes``.
    """
    scope = {
        "type": "websocket",
        "path": path.replace("{job_id}", "test-job"),
        "root_path": "",
        "headers": [],
        "query_string": b"",
    }
    return any(route.matches(scope)[0] is not Match.NONE for route in app.router.routes)
