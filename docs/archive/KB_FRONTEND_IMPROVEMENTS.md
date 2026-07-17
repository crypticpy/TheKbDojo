# Frontend Bugs, Reliability, and Fluidity Improvements

## Findings and TODOs

- [ ] Fix incorrect import path in app/page.tsx for KBEditor (should import from components/KBEditor)
- [ ] Ensure consistent global stylesheet usage (globals.css vs global.css) and remove duplicate
- [x] Remove unused imports from app/page.tsx (Divider, MotionFlex) and layout.tsx if any; streamline framer-motion usage
- [x] Guard usage of ambient audio references to avoid misleading comments; confirm assets are optional
- [ ] Verify Next.js App Router and Pages API coexistence; ensure API routes under src/pages/api are compatible in Next 14 and rewrites are correct
- [ ] Stabilize framer-motion usage with Chakra by using motion from framer-motion v7 (motion.create is deprecated); migrate to chakra factory or chakra(motion.div)
- [x] ErrorBoundary: Gate console.error logs to development only
- [x] Improve accessibility: Skip link target exists and is focusable with tabIndex
- [x] Tiptap editor selection handling: ensure debug logs are gated in production via debug utils
- [x] Jobs/WebSocket: use env-configurable backend host and handle browser offline/online events; reconnection/backoff logic present
- [x] next.config rewrites: add env-configurable BACKEND_ORIGIN; WS path also uses env via NEXT_PUBLIC_BACKEND_ORIGIN in client
- [x] Add 404/500 pages under app/ directory
- [ ] Ensure Chakra color mode manager key does not collide with other apps; keep but document
- [x] Add npm scripts for format:check and lint:fix consistency
- [ ] TypeScript strictness: enable noImplicitAny where safe in tsconfig for reliability

## Execution Plan

We will address items top-down, validating with `npm run lint` and `npm run dev` after each change.
