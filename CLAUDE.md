# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Hard Rules

- You must never change the OpenAI or Azure OpenAI request structure away from the Responses API (`client.responses.create`). This project uses the latest Responses endpoints and agentic SDK capabilities, plus Bing grounding services in Azure, without fallbacks. Always look up current documentation (web or docs MCP tool) for any endpoint before changing request code, and only make such changes when directed by the user — never as part of your own processes.
- Before starting servers, kill existing processes on ports 3000/8000 to avoid conflicts (`run_dev.py` checks this for you).

## Commands

- Run everything (canonical): `python run_dev.py` — checks ports, prints active AI provider, starts backend + frontend concurrently
- Backend only: `cd backend && python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload`
- Frontend only: `cd frontend && npm run dev`
- Frontend build / lint: `cd frontend && npm run build` / `npm run lint`
- Backend format / lint: `cd backend && python -m black .` and `python -m flake8 app/ --max-line-length=100 --ignore=E402,F401`
- Backend tests: `cd backend && pytest -v` (markers: `unit`, `integration`, `slow`; `pytest -m "not slow"` to skip slow)
  - Single test: `pytest tests/test_engine.py::test_case -v` — `tests/*_real.py` files hit real APIs and need `OPENAI_API_KEY`
  - `pytest.ini` uses `--strict-markers`; declare any new marker there or collection errors
- Frontend tests: `cd frontend && npm run test` (vitest, jsdom); single file: `npx vitest run src/path/to/file.test.tsx`
- Docker (single container runs both services via supervisord): `docker build -t kbdojo/app:dev . && docker run --rm -p 3000:3000 -p 8000:8000 --env-file .env kbdojo/app:dev`

Python tooling config (black line-length 100, isort, mypy, ruff, bandit) is centralized in the root `pyproject.toml`.

## What This App Is

KBDojo2 is a web-based knowledge-base editor (Tiptap rich text) with AI assistance: text improvement/rewrite, async multi-stage research jobs, log analysis, root-cause-analysis workflows, and KB article generation in ServiceNow KCS format. Real-time job progress is pushed over WebSockets. There is no database and no authentication — job state lives in process memory and is lost on restart.

## Architecture

### Backend (`backend/app/`, FastAPI, entrypoint `app.main:app`)

**Dual AI-provider design.** Two parallel implementations exist:
- `app/ai/` — OpenAI path: agent engine built on the `agents` SDK (`Runner.run` / `Runner.run_streamed`), named agents lazily registered in `ai/kbdojo_agents/registry.py` (kb_dojo, kb_it, root_cause, query_planner, standard_research, synthesizer, issue_breakdown).
- `app/ai_azure/` — Azure path: its own `engine.py`, `client.py`, `config.py` (deployment-name mapping, `is_reasoning_model()` — GPT-5-class reasoning deployments get minimal request params, no `temperature`), agents, and Bing-grounding tools. Agents opt into grounding via `AzureAgentConfig(use_bing_grounding=True)`; `AzureAIContext` accumulates `total_tokens` / `estimated_cost` per run.

**Provider selection** lives in `app/services/ai_service_factory.py`: `USE_AZURE_AI` env var is authoritative if set; otherwise `AI_PROVIDER=azure`; otherwise OpenAI. Azure is deliberately **not** inferred from the presence of Azure env vars. Both providers implement the `AIServiceBase` ABC (`app/services/base.py`); the factory caches a singleton and resets it if the provider changes (relevant for tests toggling env vars).

**Single route set (provider-agnostic):** `app/api/__init__.py` always mounts the smart router package (`app/api/ai/`) plus uploads — provider selection happens in the service factory at request time, never in routing. The package combines `router.py` (smart-router names) with `parity.py`/`parity_rootcause.py` (exact legacy paths the frontend calls; contract checked in `tests/test_route_parity.py`) and `research_jobs.py`/`research_stages.py` (provider-agnostic standard + deep research pipelines). The legacy routers (`responses/`, `research/`, `agents/`) were deleted in WP-5.2; their still-live pieces moved into `api/ai/` submodules. All routes sit under `/api/ai`.

**Async job pattern:** long-running work (research, kb-it, log analysis) is spawned through the shared job registry (`app/api/common/job_registry.py` — always `spawn_job`, never bare `asyncio.create_task`), tracked in the in-memory store keyed by `job_id` (`research_jobs` in `app/api/common/models.py` is its backing dict), with updates pushed to connected WebSockets and terminal-state self-cleanup. Clients poll `/research/status/{job_id}` or subscribe to the job WebSocket.

**External-context connectors (`app/connectors/`):** a registry of `ContextConnector` implementations (ServiceNow: fetch/search/write-back; Jira: fetch/search) mounted at `/api/connectors` (`GET /` descriptors, `POST /{name}/fetch|search|write`, `GET /{name}/health`). New connectors need only a package under `connectors/` (`@register_connector` class + config in `connectors/config.py`) — the router/registry are generic; by convention `kinds[0]` is the connector's primary ticket-like kind (what the incident picker uses). Security posture is non-negotiable (audit §E): instance URLs and credentials are server-config only (never client-supplied), every outbound URL passes the HTTPS/allowlist/private-IP guard in `connectors/security.py`, anything interpolated into an upstream query or URL path is regex-validated at the boundary, fetched text flows into prompts only via `ContextDocument.to_context_text()` (delimited, length-capped, treat-as-data notice), and logs carry query lengths/outcomes — never query text, article bodies, or tokens. AI job requests may carry `context_refs` (max 5), resolved server-side inside the job coroutine by `app/api/common/context_assembly.py`; unresolvable refs fail the job rather than degrade silently. Write-back is double-gated (`write_kb` capability + `SERVICENOW_ALLOW_WRITE`) and idempotent via a `kbdojo:{correlation_id}` marker. Gate/env: `CONNECTORS_ENABLED`, `CONNECTORS_ALLOWED_HOSTS`, `SERVICENOW_*`, `JIRA_*`.

**Agent Output Contract:** every AI endpoint returns `AgentContent` objects (`content`, `format`, optional `metadata` incl. `sources`) produced through `app/ai/output_normalizer.py` — never raw strings. The frontend consumes them via `frontend/src/components/KBEditor/utils/agentContent.ts`; reuse those helpers rather than ad-hoc sanitization.

`/health` degrades gracefully (still 200 without an API key) because Azure App Service probes it.

### Frontend (`frontend/`, Next.js 14, TypeScript with `strict: false`)

- **Hybrid routing:** App Router (`src/app/`) for pages; Pages Router `src/pages/api/` exists only as a proxy layer to the backend.
- **Backend proxying:** `next.config.mjs` rewrites `/api/:path*` → `${BACKEND_ORIGIN}/api/:path*` (default `http://127.0.0.1:8000`). Client code always uses relative `/api/...` paths.
- **State:** no global state library — custom hooks under `components/KBEditor/hooks/` and `components/incident/hooks/`. Real-time job tracking is centralized in `src/services/JobManager.ts` + `jobWebSocket.ts` (publisher/subscriber, auto-reconnect with backoff + ping/pong heartbeat).
- **UI:** Chakra UI (custom theme, dark/light mode) + Tailwind; Tiptap editor in `components/KBEditor/index.tsx` with custom extensions in `components/tiptap-extensions/`; incident/root-cause flow lives in `components/incident/`. Connector UX is registry-driven from `GET /api/connectors` (never hardcode a connector name): the source picker (`incident/ConnectorSourcePicker.tsx`, API helpers in `incident/utils/connectorApi.ts`) and the publish action (`KBEditor/components/ResultsModal/PublishArticleAction.tsx`, shown only when a connector advertises `write_kb`).
- Path alias `@/*` → `./src/*`.

### Configuration

One root `.env` serves both stacks (backend uses `find_dotenv()`). See `.env.example`: `USE_AZURE_AI`, `OPENAI_API_KEY`, and for Azure one of three auth methods — API key (`AZURE_OPENAI_ENDPOINT` + `AZURE_OPENAI_API_KEY`), service principal (`AZURE_AD_TENANT_ID` / `AZURE_AD_CLIENT_ID` / `AZURE_AD_CLIENT_SECRET`), or managed identity (`AZURE_USE_MANAGED_IDENTITY=true`) — plus `AZURE_OPENAI_API_VERSION`, per-model deployment names (`AZURE_DEPLOYMENT_GPT4O/GPT5/GPT5_MINI`), and `AZURE_BING_SEARCH_KEY/ENDPOINT` for grounding.

### Root-level layout notes

- `run_dev.py` / `run_prod.py` — dev and production launchers; `supervisord.conf` + `Dockerfile` run both services in one container (docker-compose is a single-service wrapper).
- Real code is in `backend/` and `frontend/`. Any stray root `src/` or similar leftovers are untracked local artifacts — do not reference them.
- Historical point-in-time planning/tracker docs (the old `AZURE_*`, `Backend.md`, `Frontend.md`, etc.) live in `docs/archive/` — do not trust them for current architecture. Living docs at root: `README.md`, `CLAUDE.md`, `DOCKER.md`, `AGENTS.md`.

## Conventions

- Backend: PEP 8 via Black, keep files under ~300 lines, break functionality into logical modules.
- Frontend: components `PascalCase.tsx`, hooks `useThing.ts`, ESLint + Prettier.
- Branch: `feature/<desc>`, `bugfix/<desc>`, `refactor/<desc>`; commits like `feat(api): add summarize endpoint`; PR title `[project] <short desc>`.
- Make sure all lints and tests pass before submitting PRs. Cloud agents: use this file for setup commands and validation steps after code changes.
