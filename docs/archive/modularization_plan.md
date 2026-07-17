# AI API Modularization Plan

## Current Issues

The current `ai.py` file (1517 lines) has grown too large and is difficult to maintain. It combines several distinct areas of functionality:

1. API endpoint definitions
2. Helper functions (client check, source parsing)
3. Synchronous endpoints using OpenAI Responses API
4. Asynchronous research endpoints with WebSocket support
5. Agent-based endpoints
6. File upload functionality

## Modularization Strategy

We'll divide the code into smaller, focused modules organized by functionality, with a target of 200-300 lines per file.

### Proposed Directory Structure

```
/app/api/
├── __init__.py         (Import and register all routers)
├── common/
│   ├── __init__.py
│   ├── client.py       (OpenAI client initialization and dependencies)
│   ├── utils.py        (Common utilities like parse_sources_from_text)
│   └── models.py       (Common data structures used across modules)
├── responses/
│   ├── __init__.py     (Router for all responses-based endpoints)
│   ├── improve.py      (Text improvement endpoints)
│   └── rewrite.py      (Structured rewrite endpoints)
├── research/
│   ├── __init__.py     (Router for all research endpoints)
│   ├── standard.py     (Standard research endpoints)
│   ├── async.py        (Async research endpoints and WebSocket)
│   └── jobs.py         (Research job management)
├── agents/
│   ├── __init__.py     (Router for all agent-based endpoints)
│   ├── actions.py      (Generic agent actions API)
│   ├── analyze.py      (Log analysis endpoints)
│   └── review.py       (Document review endpoints)
└── uploads/
    ├── __init__.py     (Router for upload endpoints)
    └── images.py       (Image upload handling)
```

## Module Functionalities

### common/client.py (~50 lines)
- OpenAI client initialization
- Client dependency injection function
- Error handling for client issues

### common/utils.py (~200 lines)
- Source parsing functionality
- Other utility functions that might be needed across modules

### common/models.py (~50 lines)
- In-memory data structures (if any not already in Pydantic models)
- Constants used across modules

### responses/improve.py (~100 lines)
- `/improve` endpoint
- `/dual-improve` endpoint

### responses/rewrite.py (~50 lines)
- `/structuredRewrite` endpoint

### research/standard.py (~100 lines)
- Standard research endpoint logic (synchronous path)

### research/async.py (~150 lines)
- Asynchronous research endpoint
- WebSocket implementation for real-time updates

### research/jobs.py (~200 lines)
- Background task implementation
- Job status management functions
- Research job querying
- Job cleanup logic

### agents/actions.py (~150 lines)
- `/agent-action` endpoint
- Action type handling

### agents/analyze.py (~50 lines)
- `/analyzeLog` endpoint

### agents/review.py (~100 lines)
- `/full-document-review` endpoint
- Streaming endpoints if applicable

### uploads/images.py (~50 lines)
- `/upload-image` endpoint
- File handling functionality

## Implementation Steps

1. Create the directory structure
2. Move shared functionality to common modules first
3. Create individual feature modules with proper imports
4. Update the main router in `__init__.py` to include all subrouters
5. Update `/app/main.py` to properly import the new structure
6. Test to ensure all endpoints work as expected

## Important Considerations

- Ensure proper error handling is maintained across all modules
- Keep all imports absolute for maintainability
- Make sure all endpoints maintain their current API contracts
- Document module responsibilities in docstrings

## Migration Timeline

1. Common modules (utilities first) - These form the foundation
2. Simple endpoints (improve, rewrite, analyze) - Less complex to migrate
3. Research endpoints (standard, async) - More complex with background processing
4. Agent endpoints and uploads - Final components

This modularization will significantly improve maintainability, readability, and extensibility of the codebase while keeping related functionality together.