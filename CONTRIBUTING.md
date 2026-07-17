# Contributing to KBDojo2

Thanks for your interest in contributing! This document covers how to set up a development environment, the conventions the project follows, and what we expect in a pull request.

## Development setup

Prerequisites: Python 3.11+, Node.js 20+, and an OpenAI API key (or Azure OpenAI credentials).

```bash
git clone https://github.com/crypticpy/TheKbDojo.git
cd KBDojo2
./setup.sh                 # installs backend + frontend deps and pre-commit hooks
cp .env.example .env       # then add your OPENAI_API_KEY
python run_dev.py          # starts backend (:8000) and frontend (:3000)
```

`run_dev.py` checks that ports 3000/8000 are free and prints the active AI provider before starting both services. See [README.md](README.md) for Docker-based setup and [CLAUDE.md](CLAUDE.md) for the full architecture overview.

## Running tests and lints

Backend (from `backend/`):

```bash
pytest -m "not slow"                                        # test suite (skip slow/API tests)
python -m black .                                           # format
python -m flake8 app/ --max-line-length=100 --ignore=E402,F401  # lint
```

Tests in `backend/tests/*_real.py` hit real APIs and require `OPENAI_API_KEY`; they are excluded from normal runs via markers. New pytest markers must be declared in `pytest.ini` (`--strict-markers` is enabled).

Frontend (from `frontend/`):

```bash
npm run lint
npm run test               # vitest
npm run build
```

All lints and tests must pass before a PR is submitted.

## Conventions

- **Backend**: PEP 8 via Black (line length 100), modules `snake_case`, classes `PascalCase`. Keep files under ~300 lines — break functionality into logical modules. Python tooling config (black, isort, mypy, ruff, bandit) is centralized in the root `pyproject.toml`.
- **Frontend**: ESLint + Prettier, components `PascalCase.tsx`, hooks `useThing.ts`.
- **Branches**: `feature/<desc>`, `bugfix/<desc>`, `refactor/<desc>`.
- **Commits**: conventional prefixes — `feat:`, `fix:`, `refactor:`, `docs:`, `test:`, `chore:` (e.g. `feat(api): add summarize endpoint`).
- **PR titles**: `[project] <short desc>`. Explain the purpose, link related issues, and include screenshots for UI changes.

## Architectural ground rules

A few constraints that PRs must respect (see [CLAUDE.md](CLAUDE.md) for details):

- **Responses API only**: never change OpenAI/Azure request code away from the Responses API (`client.responses.create`). Check current provider documentation before touching request code.
- **Agent Output Contract**: every AI endpoint returns `AgentContent` objects via `app/ai/output_normalizer.py` — never raw strings. The frontend consumes them through `frontend/src/components/KBEditor/utils/agentContent.ts`.
- **Async jobs**: long-running work goes through the shared job registry (`app/api/common/job_registry.py` — always `spawn_job`, never bare `asyncio.create_task`).
- **Connector security**: connector instance URLs and credentials are server-config only; all outbound URLs pass the guard in `backend/app/connectors/security.py`; fetched text enters prompts only via `ContextDocument.to_context_text()`. Logs must never contain query text, article bodies, or tokens.

## Reporting bugs and requesting features

Open a GitHub issue with steps to reproduce (for bugs) or the problem you're trying to solve (for features). For security vulnerabilities, see [SECURITY.md](SECURITY.md) — please do not open public issues for those.
