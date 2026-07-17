# Repository Guidelines

## Project Structure & Module Organization
The backend FastAPI app lives in `backend/app` with `app.main:app` as the entrypoint, and its pytest suite resides in `backend/tests`. Frontend sources sit under `frontend/src` using the Next.js App Router. Use `run_dev.py` to launch both services, or run each stack from its own directory when debugging.

## Build, Test, and Development Commands
- `python run_dev.py` — boots FastAPI on :8000 and Next.js on :3000 for integrated development.
- `cd backend && python -m uvicorn app.main:app --reload --port 8000` — backend only.
- `cd frontend && npm run dev` — frontend only.
- `cd backend && pytest -v` or `pytest -m "not slow"` — execute the test suite.

## Coding Style & Naming Conventions
Back-end Python adheres to Black formatting, Ruff/Flake8 lint rules, and mypy type hints with 4-space indents; modules use `snake_case`, classes `PascalCase`, and constants `UPPER_SNAKE_CASE`. Front-end TypeScript follows ESLint + Prettier with 2-space indents, components named `PascalCase.tsx`, hooks `useThing.ts`, functions camelCase, and constants upper snake case.

## Agent Output Contract
- Every AI endpoint must return `AgentContent` objects (`content`, `format`, optional `metadata`) after running responses through `app.ai.output_normalizer`. Strings are no longer returned directly.
- Frontend consumers render agent payloads via `frontend/src/components/KBEditor/utils/agentContent.ts`. Reuse those helpers for new modals or insertion paths instead of rolling ad-hoc sanitization.
- When extending tools or prompts, request semantic HTML with clear headings/lists so the renderer can preserve structure, and include sources in `metadata` when available.
- The log analysis entrypoint now runs as an async job: phase 1 triages the raw logs, phase 2 researches remediation queries, and phase 3 synthesizes a troubleshooting guide. Progress is published via the standard job/WebSocket channels.

## Testing Guidelines
Write pytest cases in `backend/tests/test_*.py`, tagging behaviors with markers from `backend/pytest.ini` (e.g., `@pytest.mark.unit`). Prefer black-box tests that mirror API usage, keep fixtures lightweight, and describe behavior (`test_engine_handles_empty_input`). Always run pytest before raising a pull request.

## Commit & Pull Request Guidelines
Commits should be scoped and imperative such as `feat(api): add summarize endpoint`, and branches follow `feature/<desc>` or `bugfix/<desc>`. PRs titled `[project] <short desc>` must explain purpose, link any issues, and include screenshots for UI updates. Ensure lint (`ruff`, `flake8`, `black --check`, `mypy`, `bandit`, `npm run lint`, `npm run format`) and tests pass locally.

## Security & Configuration Tips
Load secrets from `.env` files and keep credentials out of version control. Confirm CORS and API key settings before deployment, and run `bandit -r backend/app` to surface security concerns. Review Azure OpenAI request structures against current documentation before modifying API calls.
