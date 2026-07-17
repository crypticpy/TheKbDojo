You must never change the OpenAI or Azure OpenAI requests structure away from the requests endopint. We are using the latest requests endpoints and agentic SDK capabilities in this project. You should always look up the current documentation about any endpoint on the web or with your Context 7 mcp tool before making any changes. You should only make changes when directed by the user, never as part of your own processes. You only write to using the requests endpoint, and bing grounding services in azure, without fallbacks.

Development Commands

- Run all services: `python run_dev.py` (concurrently starts backend and frontend)
- Backend only: `cd backend && python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload`
- Frontend only: `cd frontend && npm run dev`
- Frontend build: `cd frontend && npm run build`
- Frontend lint: `cd frontend && npm run lint`
- Backend lint: `cd backend && python -m black .` and `cd backend && python -m flake8`

## Development Guidelines

- Before starting, kill existing servers to avoid port conflicts
- Backend (Python/FastAPI):
  - Python files should follow PEP 8 style and be formatted with Black
  - Keep file size under ~300 lines per file as per architecture guidelines
  - Break down functionality into logical modules
- Frontend (Next.js/TypeScript):
  - TypeScript for type safety with `strict: false` setting
  - Component-based architecture using React 18 and Next.js 14
  - CSS: Tailwind with @chakra-ui/react for UI components
  - Path aliases: `@/*` maps to `./src/*`
  - Editor uses Tiptap for rich text editing

## Architecture Patterns

- Clear separation between frontend and backend
- Modular design with distinct responsibilities
- Follow naming conventions in existing code
- Comprehensive error handling
- Keep related functionality together

## CI, PR, and Agent Instructions

- Make sure all lints and tests pass before submitting PRs or Codex tasks.
- Run all setup and lint commands listed above as part of the setup in CI/CD and cloud agent environments.
- Cloud agents: Use this file for setup commands and validation steps after code changes.

## Branch/PR Naming

- Branch: `feature/<desc>`, `bugfix/<desc>`, `refactor/<desc>`
- PR title: `[project] <short desc>`
