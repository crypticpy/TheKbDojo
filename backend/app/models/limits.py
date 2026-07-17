# backend/app/models/limits.py
"""Input-size ceilings for API request fields (WP-2.6).

One place to tune how much text the API accepts per field class. The
values are generous — real KB articles and log excerpts fit with room
to spare — but bounded, so a single request can't balloon process
memory or an agent prompt.

All limits are characters, overridable via environment variables.
"""

import os

# Raw log pastes are the largest legitimate inputs (~512 KB).
MAX_LOG_CHARS = int(os.getenv("MAX_LOG_CHARS", str(512 * 1024)))

# Document-scale fields: editor content, selections, context (~256 KB).
MAX_DOCUMENT_CHARS = int(os.getenv("MAX_DOCUMENT_CHARS", str(256 * 1024)))

# Query/instruction-scale fields: prompts, research queries (~16 KB).
MAX_QUERY_CHARS = int(os.getenv("MAX_QUERY_CHARS", str(16 * 1024)))
