# Frontend notes

- API co-existence: This app uses the Next.js App Router (src/app) for pages and keeps API routes under src/pages/api for server-only handlers. This is supported in Next 14. Requests to /api/\* are proxied to the backend via next.config.mjs rewrites, and some calls hit Next API routes directly. WebSockets connect directly to the backend using NEXT_PUBLIC_BACKEND_ORIGIN.
- Chakra color mode: Uses a custom localStorage key `kb-dojo-color-mode` via `createLocalStorageManager` to avoid hydration mismatches and prevent clashes with other apps.
- Environment configuration:
  - BACKEND_ORIGIN (server) controls rewrite destination for /api/\*
  - NEXT_PUBLIC_BACKEND_ORIGIN (client) controls direct fetches and WebSocket connections from the browser
