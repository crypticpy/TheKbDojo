# Docker: Build, Run, and Validate

This repository ships a single production container that runs:
- FastAPI backend via uvicorn on 0.0.0.0:8000 (internal)
- Next.js frontend (next start) on 0.0.0.0:3000 (exposed)
- Both are supervised under `supervisord` with `tini` as PID 1.

## Prereqs
- Docker (BuildKit recommended)
- Optional: Docker Compose v2

## Build

```bash
docker build -t kbdojo/app:dev .
```

This uses the multistage `Dockerfile` at the repo root. The Node builder compiles the Next.js app and we reuse that toolchain inside the Python runtime layer so no additional apt repositories are required.

## Run

```bash
docker run --rm \
  -p 3000:3000 \
  -p 8000:8000 \
  kbdojo/app:dev
```

Provide `OPENAI_API_KEY` via `--env OPENAI_API_KEY=...` or `--env-file .env` so AI endpoints work; without it the backend starts in a degraded mode and logs a warning. If Docker reports that port 3000 or 8000 is already allocated, stop the previous container (`docker ps` → `docker stop <name>`) or choose alternate host ports.

## Validate
# Backend health
curl -f http://127.0.0.1:8000/health

# Frontend responds
curl -I http://127.0.0.1:3000

# Frontend rewrites to backend
curl -I http://127.0.0.1:3000/api/health

Logs will show both uvicorn and Next.js processes managed by supervisor. Stopping the container terminates both cleanly (tini + stop/killasgroup).

## Compose (optional)
docker compose up --build

## Design Notes
- Node 20 (NodeSource) and Python 3.11-slim (bookworm) are used for a stable, secure runtime.
- Multistage build: Node builder creates `.next` and production `node_modules`; final image runs both services.
- Non-root user `appuser` (UID/GID 10001). Runtime-writable folder: `/app/backend/uploads`.
- Frontend rewrites route `/api/*` to the backend; `BACKEND_ORIGIN` defaults in `frontend/next.config.mjs`.
- Dev workflow (unchanged): `python run_dev.py` runs FastAPI on :8000 and Next.js on :3000 with auto-reload.

## Next Steps (optional)
- Split Python dev/test requirements from runtime to slim the image.
- Switch Next.js to output "standalone" for a smaller runtime footprint.
- Add CI to build/push images and run container scans.
