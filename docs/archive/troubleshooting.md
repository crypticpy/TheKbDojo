# KB Dojo 2 Troubleshooting

## Issue Summary
KB Dojo frontend is experiencing API errors with a 404 Not Found when trying to use features like "Research" and "Improve Selection". The backend appears to be missing required dependencies.

## Environment
- Python environment: `/Users/aiml/Projects/KBDojo2/.venv/bin/python`
- OpenAI package installed: `openai 1.66.3`
- Missing package: `openai-agents` (required by the backend)

## Findings

### 1. Frontend Configuration
- Next.js config (`next.config.mjs`) has API routes configured to proxy to backend:
  ```javascript
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: "http://127.0.0.1:8000/api/:path*",
      }
    ];
  }
  ```

### 2. Backend Issues
- When running the backend server, it fails with:
  ```
  ModuleNotFoundError: No module named 'agents'
  ```
- Backend is trying to import `agents` module in `/backend/app/ai/agent_setup.py`:
  ```python
  from agents import (
    Agent,
    function_tool,
    WebSearchTool,
    RunContextWrapper,
    ModelSettings,
    set_default_openai_key,
    set_tracing_disabled,
    RunResult,
  )
  ```
- The package needed appears to be `openai-agents` which is available on PyPI (version 0.0.14)
- Package `openai` is installed but `openai-agents` is missing

### 3. API Errors
- Frontend logs show 404 errors for API calls like:
  ```
  POST http://localhost:3000/api/ai/research 404 (Not Found)
  callAIApi @ api.ts:38
  ```
- The error occurs because the backend server is not running due to the missing dependency

### 4. Attempted Solutions
- Verified the OpenAI package is installed correctly
- Confirmed the backend server is not running
- Attempted to start the backend server, which revealed the missing `agents` module
- Identified that `openai-agents` package needs to be installed

## Next Steps
1. Install the required `openai-agents` package in the virtual environment
2. Ensure all other backend dependencies from `requirements.txt` are installed
3. Start the backend server properly
4. Test the frontend API calls after the backend is running

## Commands
- Install dependencies: `pip install openai openai-agents`
- Start backend server: `cd backend && python -m uvicorn app.main:app --host 0.0.0.0 --port 8000`