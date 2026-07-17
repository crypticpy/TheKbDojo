# Backend Bug Report

This document summarizes issues found during static analysis (ruff, flake8, mypy, bandit) without making code changes.

Tools run
- ruff check backend/: All checks passed
- flake8 backend/: Multiple style issues (E501 line too long, unused imports, import-order) across many files
- mypy backend/: 35 errors across 11 files
- bandit -r backend/app: no findings

High-priority type/runtime risks (from mypy)
1) OpenAI client typing and None cases
   - File: backend/app/api/common/client.py
   - Errors: Incompatible types in assignment (None to OpenAI) for OPENAI_CLIENT when init fails or key missing.
   - Risk: get_openai_client returns HTTP 503 when None; typing mismatches could hide real None handling issues.

2) Agent engine streaming types
   - File: backend/app/ai/engine.py
   - Error: Incompatible types in "await" (actual type RunResultStreaming, expected Awaitable[Any]) at Runner.run_streamed
   - Risk: SDK API surface might be sync-returning a stream object; awaiting it may be wrong, leading to runtime errors when streaming.

3) Pydantic Field usage mismatch
   - File: backend/app/models/ai_models.py:222
   - Error: No overload of Field matches arguments (Ellipsis, str, int)
   - Likely location: versions: list[ImprovementVersion] = Field(..., description=..., min_items=1)
   - Risk: Wrong keyword arg or signature for pydantic v2 Field; may cause runtime validation errors.

4) Unreachable multiple inheritance constructs
   - Files: 
     - backend/app/ai/tools/analysis_tools.py (subclass of str and StructuredResearchOutput), several unreachable statements
     - backend/app/api/agents/rootcause/tasks.py (subclass of str and RootCauseAnalysisResponse), unreachable
     - backend/app/api/research/jobs.py (subclass of str and StructuredResearchOutput), unreachable
     - backend/app/api/research/standard.py (subclass of str and StructuredResearchOutput), unreachable
     - backend/app/api/research/async_research.py (subclass of str and StructuredResearchOutput), unreachable
   - Risk: These indicate code paths or constructs that can never run (likely trying to use typing tricks or literal narrowing). Could conceal bugs or dead code.

5) Rootcause utils/model conversions typing
   - File: backend/app/api/agents/rootcause/utils.py
   - Errors: "Subclass of dict[Any, Any] and SearchQueryInfo cannot exist" etc. However, the current code indicates conversion via model constructors; mypy error list might be from a previous version or different file. Needs double-check with the current utils implementation to ensure correct typing for inputs and outputs.

6) WebSocket job types and dict usage
   - File: backend/app/api/common/models.py
   - Errors: Need type annotation for connected_clients; incompatible assignment to a str
   - Risk: Global mutable without type hint and misuse of dicts; could break WebSocket broadcast logic.

7) QueryUpdateInfo construction types
   - File: backend/app/api/agents/rootcause/tasks.py
   - Errors: Passing object where int/str expected for multiple fields
   - Risk: Dicts with unknown typing being passed to pydantic models; runtime validation exceptions during job updates.

Medium-priority issues
- flake8 E402: module import not at top of file in several modules (main.py, standard.py, registry). Could cause side-effect ordering problems.
- Many E501 long lines across agent files and API modules; style issue but readable once wrapped.
- Unused imports (F401) in ai/__init__.py and registry.py.

Potential runtime robustness concerns (manual scan)
- backend/app/api/common/client.py: Logging configured at import; could duplicate handlers in reload
- Engine truncation helper uses isinstance(value, Sequence) and not isinstance of bytes/str; uses "str | bytes | bytearray" union which requires Python 3.10+, OK here. Looks fine.
- get_openai_client raises HTTPException on None; good, but FastAPI dependency wiring not shown here.

Recommended next steps (no code changes yet)
- Fix mypy blockers first (OpenAI client typing, Runner.run_streamed await pattern, Pydantic Field usage) as they likely reflect real runtime issues
- Add explicit types for global dicts and messages in WebSocket models
- Remove/replace unreachable inheritance constructs and validate intended behavior
- Clean unused imports and reorder imports to the top to resolve E402
- Wrap long lines to <=100 chars to align with Black/flake8 config

Appendix: mypy error list (abridged)
- backend/app/api/common/client.py: OPENAI_CLIENT typing None vs OpenAI
- backend/app/ai/engine.py: await on RunResultStreaming
- backend/app/models/ai_models.py: Field overload mismatch
- backend/app/api/agents/rootcause/utils.py: dict subclassing/unreachable (verify file content vs errors)
- backend/app/api/common/models.py: missing type annotations; incompatible assignment
- backend/app/api/agents/rootcause/tasks.py: QueryUpdateInfo arg types
- backend/app/api/research/jobs.py: unreachable subclassing; statements unreachable
- backend/app/api/research/standard.py: unreachable subclassing; E402
- backend/app/api/research/async_research.py: unreachable subclassing
- backend/test_source_parsing.py: missing import app.api.ai
