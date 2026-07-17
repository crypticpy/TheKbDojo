# kb-dojo-backend/app/models/ai_models.py
"""
Pydantic models for API request and response validation.

These models define the expected structure for data exchanged
between the frontend and the AI backend endpoints.
"""

from enum import Enum  # Add explicit enum import
from typing import Any, Literal

from pydantic import BaseModel, Field

from .limits import MAX_DOCUMENT_CHARS, MAX_LOG_CHARS, MAX_QUERY_CHARS

try:
    # Pydantic v2 alias helper
    from pydantic import AliasChoices
except Exception:  # pragma: no cover
    AliasChoices = None  # Fallback; tests target v2

# --- Data Models ---


class Source(BaseModel):
    """Model for a citation source."""

    title: str
    url: str
    snippet: str | None = None


class AgentContentFormat(str, Enum):
    """Enumerates the supported formats for agent generated content."""

    HTML = "html"
    MARKDOWN = "markdown"
    TEXT = "text"
    JSON = "json"


class AgentContent(BaseModel):
    """Normalized representation of agent output with rendering hints."""

    content: str = Field(..., description="The agent generated body of text.")
    format: AgentContentFormat = Field(
        AgentContentFormat.HTML,
        description="Declared format so the client can render consistently.",
    )
    metadata: dict[str, Any] | None = Field(
        default=None,
        description="Optional metadata such as original format markers or tooling info.",
    )


# --- Request Models ---


class ImproveRequest(BaseModel):
    """Request model for the /improve endpoint.

    Accepts both the canonical keys ('selected_text', 'prompt')
    and legacy/test keys ('text', 'context') via validation aliases
    to ensure 503 is returned when the OpenAI client is missing
    instead of a 422 validation error.
    """

    selected_text: str = Field(
        ...,
        max_length=MAX_DOCUMENT_CHARS,
        description="The text selected by the user in the editor.",
        examples=["This is some text that needs improvement."],
        validation_alias=AliasChoices("selected_text", "text") if AliasChoices else "selected_text",
    )
    prompt: str = Field(
        ...,
        max_length=MAX_QUERY_CHARS,
        description="The user's instruction for how to improve the text.",
        examples=["Make it more concise.", "Fix grammar errors."],
        validation_alias=AliasChoices("prompt", "context") if AliasChoices else "prompt",
    )


class DualImproveRequest(BaseModel):
    """Request model for the /dual-improve endpoint.

    Accepts both canonical and legacy/test keys via validation aliases.
    """

    selected_text: str = Field(
        ...,
        max_length=MAX_DOCUMENT_CHARS,
        description="The text selected by the user in the editor.",
        examples=["This is some text that needs improvement."],
        validation_alias=AliasChoices("selected_text", "text") if AliasChoices else "selected_text",
    )
    prompt: str = Field(
        ...,
        max_length=MAX_QUERY_CHARS,
        description="The user's instruction for how to improve the text.",
        examples=["Make it more concise.", "Fix grammar errors."],
        validation_alias=AliasChoices("prompt", "context") if AliasChoices else "prompt",
    )


class ContextRef(BaseModel):
    """A reference to an external record a connector should fetch into context."""

    connector: str = Field(
        ...,
        min_length=1,
        max_length=50,
        description="Registry name of the connector to fetch from (e.g. 'servicenow').",
    )
    external_id: str = Field(
        ...,
        min_length=1,
        max_length=200,
        description="The record's identifier in the source system.",
    )
    kind: str = Field(
        default="incident",
        min_length=1,
        max_length=50,
        description="Record type in the source system, e.g. 'incident'.",
    )


class ResearchRequest(BaseModel):
    """Request model for the /research endpoint."""

    query: str = Field(
        ...,
        max_length=MAX_QUERY_CHARS,
        description="The research query provided by the user.",
        examples=["What are the best practices for writing KB articles?"],
    )
    context_text: str = Field(
        "",
        max_length=MAX_DOCUMENT_CHARS,
        description="Optional context text from the editor to provide additional context for the research.",
        examples=[
            "This is the current content of the editor that provides context for the research."
        ],
    )
    research_type: Literal["standard", "deep"] = Field(
        "standard",
        description="Specifies the type of research: 'standard' for focused search, 'deep' for broader, multi-search synthesis.",
        examples=["standard", "deep"],
    )
    context_refs: list[ContextRef] | None = Field(
        default=None,
        max_length=5,
        description="Optional external records for a connector to fetch server-side and fold into context before research runs.",
    )


class StructuredRewriteRequest(BaseModel):
    """Request model for the /structuredRewrite endpoint."""

    content: str = Field(
        ...,
        max_length=MAX_DOCUMENT_CHARS,
        description="The content to be rewritten into a structured format.",
        examples=["Article Title: Intro to FastAPI. Content: FastAPI is a web framework..."],
    )


class AnalyzeLogRequest(BaseModel):
    """Request model for the /analyzeLog agent endpoint."""

    log_text: str = Field(
        ...,
        max_length=MAX_LOG_CHARS,
        description="The raw log text to be analyzed.",
        examples=["[ERROR] 2023-10-27: Database connection failed."],
    )
    prompt: str = Field(
        ...,
        max_length=MAX_QUERY_CHARS,
        description="The specific question or instruction for analyzing the logs.",
        examples=["Summarize the errors.", "Are there any critical warnings?"],
    )


class StreamImproveRequest(BaseModel):
    """Request model for the /stream-improve endpoint (query parameters)."""

    selected_text: str = Field(..., max_length=MAX_DOCUMENT_CHARS, description="Text to improve.")
    prompt: str = Field(..., max_length=MAX_QUERY_CHARS, description="Improvement instruction.")


class AgentActionRequest(BaseModel):
    """Request model for the generic /agent-action endpoint."""

    action: Literal[
        "add_note",
        "add_warning",
        "add_notice",  # Added action for KCS Notice
        "format_table",
        "format_code",
        "generate_code",
        "research",  # Performs web search using advanced_web_search tool
        "generate_faqs",  # Requires full_content
        "generate_section",  # Requires heading/prompt
    ] = Field(
        ...,
        description="The specific action the agent should perform using its tools.",
        examples=["add_note", "format_code", "research"],
    )
    selected_text: str | None = Field(
        None,
        max_length=MAX_DOCUMENT_CHARS,
        description="The text selected by the user in the editor (if applicable).",
        examples=["Remember to discharge static electricity before opening the case."],
    )
    prompt: str | None = Field(
        None,
        max_length=MAX_QUERY_CHARS,
        description="A prompt or heading needed for certain actions.",
        examples=["python code for http request", "Troubleshooting Steps"],
    )
    full_content: str | None = Field(
        None,
        max_length=MAX_DOCUMENT_CHARS,
        description="The full content of the editor, needed for context-aware actions like FAQ generation.",
    )
    language_hint: str | None = Field(
        None, description="Optional language hint for code formatting.", examples=["python", "bash"]
    )


class FullReviewRequest(BaseModel):
    """Request model for the /full-document-review endpoint."""

    full_content: str = Field(
        ...,
        max_length=MAX_DOCUMENT_CHARS,
        description="The entire HTML content of the document to be reviewed.",
    )


class RootCauseAnalysisRequest(BaseModel):
    """Request model for the /rootcause-analyze endpoint."""

    issue_description: str = Field(
        ...,
        max_length=MAX_DOCUMENT_CHARS,
        description="The description of the issue to be analyzed.",
        examples=[
            "After upgrading to version 3.2, the application fails to start with an error about missing dependencies."
        ],
    )
    editor_content: str = Field(
        ...,
        max_length=MAX_DOCUMENT_CHARS,
        description="The current content of the KB editor when the issue was encountered.",
        examples=[
            "<h1>Product Documentation</h1><p>This article describes the installation process...</p>"
        ],
    )
    context_text: str | None = Field(
        None,
        max_length=MAX_DOCUMENT_CHARS,
        description="Optional additional context about the system or environment.",
        examples=["Running on Ubuntu 20.04 with Java 11."],
    )
    analysis_type: Literal["basic", "deep"] = Field(
        "deep",
        description="Specifies the type of analysis: 'basic' for quick analysis, 'deep' for comprehensive root cause investigation.",
        examples=["basic", "deep"],
    )
    context_refs: list[ContextRef] | None = Field(
        default=None,
        max_length=5,
        description="Optional external records for a connector to fetch server-side and fold into context before analysis runs.",
    )


# --- Response Models ---


class ImproveResponse(BaseModel):
    """Response model for the /improve endpoint."""

    improved_text: AgentContent = Field(
        ..., description="The AI-generated improved version of the text."
    )


class ImprovementVersion(BaseModel):
    """Model for an improvement version in dual-improve results."""

    version_id: str = Field(
        ...,
        description="The identifier for this improvement version.",
        examples=["concise", "detailed"],
    )
    description: str = Field(
        ...,
        description="A short description of this improvement version.",
        examples=["Concise and straightforward", "Detailed with examples"],
    )
    improved_text: AgentContent = Field(
        ...,
        description="The AI-generated improved version of the text.",
    )


class DualImproveResponse(BaseModel):
    """Response model for the /dual-improve endpoint."""

    original_text: str = Field(
        ...,
        description="The original text provided by the user.",
        examples=["This is the original text content."],
    )
    versions: list[ImprovementVersion] = Field(
        ...,
        description="The list of improvement versions generated by the AI.",
        json_schema_extra={"minItems": 1},
    )


class ResearchResponse(BaseModel):
    """Response model for the /research endpoint."""

    research_summary: AgentContent = Field(
        ..., description="The summary of the web research results."
    )
    sources: list[Source] | None = Field(
        None, description="A list of sources used for the research summary."
    )


class KBRewriteOutput(BaseModel):
    """
    Structured output model for the /structuredRewrite endpoint.
    Ensures the AI returns JSON in the expected format.
    """

    new_text: str = Field(..., description="The rewritten text content.")
    notes: str | None = Field(
        None, description="Optional notes or comments from the AI about the rewrite."
    )


class AnalyzeLogResponse(BaseModel):
    """Response model for the /analyzeLog agent endpoint."""

    analysis: AgentContent = Field(
        ..., description="The result of the log analysis performed by the agent."
    )


class AgentActionResponse(BaseModel):
    """Response model for the /agent-action endpoint."""

    result_text: AgentContent = Field(
        ...,
        description="The text result generated by the agent's action (e.g., formatted block, generated code/FAQs/section).",
    )


class FullReviewResponse(BaseModel):
    """Response model for the /full-document-review endpoint."""

    reviewed_content: AgentContent = Field(
        ...,
        description="The fully reviewed and potentially rewritten document content.",
    )


class RootCauseAnalysisResponse(BaseModel):
    """Response model for the /rootcause-analyze endpoint."""

    analysis_summary: AgentContent = Field(
        ..., description="Summary of the root cause analysis findings."
    )
    possible_causes: list[str] = Field(
        ...,
        description="List of potential root causes for the issue, in order of likelihood.",
        # Removed min_items constraint which was causing the OpenAI API error
    )
    solution_steps: AgentContent = Field(..., description="Step-by-step solution guide.")
    sources: list[Source] | None = Field(
        None, description="A list of sources referenced during the analysis."
    )


class StructuredResearchOutput(BaseModel):
    """Structured output model for research results to ensure consistent formatting."""

    content: str  # HTML-formatted content
    sources: list[Source]  # List of sources


# --- WebSocket Research Models ---


class ResearchJobStatus(str, Enum):
    """Enumeration of possible research job statuses."""

    QUEUED = "queued"
    PLANNING = "planning"
    SEARCHING = "searching"
    SYNTHESIZING = "synthesizing"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"
    INTERRUPTED = "interrupted"  # lost to a server restart (Stage 6 drain)


class ResearchJobResponse(BaseModel):
    """Response model for the async research job creation endpoint."""

    job_id: str
    status: ResearchJobStatus


class ResearchJobStatusResponse(BaseModel):
    """Response model for the research job status endpoint."""

    job_id: str
    status: ResearchJobStatus
    progress: str
    result: ResearchResponse | None = None
    error: str | None = None


class RootCauseJobResponse(BaseModel):
    """Response model for the async root cause analysis job creation endpoint."""

    job_id: str
    status: ResearchJobStatus  # Reusing the ResearchJobStatus enum


class SearchQueryInfo(BaseModel):
    """Model for search query information in root cause analysis."""

    query: str
    index: int
    total: int
    status: str
    characters: int | None = None
    started_at: float | None = None
    completed_at: float | None = None

    class Config:
        """Pydantic model configuration."""

        extra = "allow"  # Allow extra fields to avoid serialization errors


class QueryUpdateInfo(BaseModel):
    """Model for individual query update in root cause analysis."""

    index: int
    query: str
    status: str
    characters: int | None = None
    timestamp: float

    class Config:
        """Pydantic model configuration."""

        extra = "allow"  # Allow extra fields to avoid serialization errors


class RootCauseJobStatusResponse(BaseModel):
    """Response model for the root cause analysis job status endpoint."""

    job_id: str
    status: ResearchJobStatus  # Reusing the ResearchJobStatus enum
    progress: str
    result: RootCauseAnalysisResponse | None = None
    error: str | None = None
    all_search_queries: list[SearchQueryInfo] | None = None  # Full list of search queries
    query_update: QueryUpdateInfo | None = None  # Single query update (for backward compatibility)
    query_updates: list[QueryUpdateInfo] | None = None  # List of all query updates


# --- Health Check ---


class HealthResponse(BaseModel):
    """Response model for the /health endpoint."""

    status: str = Field("ok", description="Indicates the service status.")
