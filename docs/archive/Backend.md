# KBDojo2 Backend Architecture

## Overview
KBDojo2 backend is a modern FastAPI application that provides AI-powered knowledge base assistance through OpenAI's Agent SDK. It features asynchronous research capabilities, real-time WebSocket updates, and a comprehensive agent system for various knowledge management tasks.

## Tech Stack

### Core Framework
- **FastAPI** - Modern async web framework with automatic API documentation
- **Python 3.11+** - Asynchronous programming with type hints
- **Pydantic** - Data validation and settings management
- **Uvicorn** - ASGI server for production deployment

### AI & Research
- **OpenAI Agent SDK** - AI agent orchestration and tool execution
- **HTTPX** - Async HTTP client for external API calls
- **BeautifulSoup4** - Web scraping and content parsing
- **Requests** - Synchronous HTTP requests where needed

### Real-time Communication
- **WebSocket** - Real-time job status updates
- **AsyncIO** - Concurrent task execution
- **Background Tasks** - Long-running job processing

## Project Structure

```
backend/app/
├── main.py              # FastAPI application entry point
├── api/                 # API route handlers
│   ├── agents/         # AI agent actions and analysis
│   │   ├── actions.py  # Generic agent tool execution
│   │   ├── analyze.py  # Document and log analysis
│   │   ├── review.py   # Full document review
│   │   └── rootcause/  # Root cause analysis workflow
│   ├── common/         # Shared models and utilities
│   │   ├── client.py   # OpenAI client configuration
│   │   ├── models.py   # Pydantic data models
│   │   └── utils.py    # Utility functions
│   ├── research/       # Research job management
│   │   ├── async_research.py # Async research orchestration
│   │   ├── jobs.py     # Job status and WebSocket handling
│   │   ├── kb_it.py    # KB article generation
│   │   └── standard.py # Synchronous research
│   ├── responses/      # Text improvement and rewriting
│   │   ├── improve.py  # Single and dual text improvement
│   │   └── rewrite.py  # Document rewriting capabilities
│   └── uploads/        # File upload handling
│       └── images.py   # Image upload and processing
├── ai/                 # AI agent system
│   ├── context.py      # Shared agent context
│   ├── engine.py       # Agent orchestration engine
│   ├── kbdojo_agents/  # Agent implementations
│   │   ├── base.py     # Base agent class
│   │   ├── registry.py # Agent registration system
│   │   └── [agents]/   # Individual agent implementations
│   └── tools/          # Agent tools and utilities
│       ├── analysis_tools.py # Log analysis and debugging
│       └── content_tools.py  # KB content formatting
└── models/             # Data models and types
    └── ai_models.py    # AI-specific model definitions
```

## Core Architecture

### 1. FastAPI Application (`main.py`)
**Application Configuration:**
- Comprehensive CORS setup for WebSocket and API support
- Static file serving for uploaded content
- Extensive logging configuration for debugging
- Health check endpoints for monitoring
- Environment validation (OpenAI API key)

**Key Features:**
- Automatic API documentation generation
- Request/response logging for development
- Graceful startup and shutdown handling
- Error handling middleware

### 2. API Layer Organization

#### Modular Router Structure
- **Hierarchical routing** with clear module separation
- **API versioning** via `/api/ai` prefix
- **Dependency injection** for shared resources
- **Consistent error handling** across all endpoints

#### Key API Modules

**Agents (`/api/agents/`)**
- Generic agent action execution
- Document and log analysis
- Full document review capabilities
- Specialized root cause analysis workflow

**Research (`/api/research/`)**
- Asynchronous research job management
- WebSocket-based status updates
- KB article generation
- Standard synchronous research

**Responses (`/api/responses/`)**
- Text improvement (single and dual-mode)
- Document rewriting and enhancement
- Source attribution and citation

### 3. AI Agent System

#### Agent Architecture
**Registry Pattern Implementation:**
```python
@register_agent("kb_dojo")
class KBDojoAgent(BaseAgent):
    def __init__(self, config: AgentConfig):
        super().__init__(config)
        # Agent-specific initialization
```

**Core Components:**
- **BaseAgent**: Abstract base class with common functionality
- **AgentConfig**: Configuration dataclass for consistent setup
- **Registry**: Decorator-based registration with lazy loading
- **Context System**: Shared state management across agents

#### Agent Types

**KBDojoAgent** - General-purpose KB assistant
- Comprehensive tool suite for KB operations
- Web search and content analysis
- Note, warning, and code block generation
- Source attribution and citation management

**QueryPlannerAgent** - Research planning and strategy
- Multi-query research planning
- Search strategy optimization
- Query decomposition and refinement

**SynthesizerAgent** - Research result synthesis
- Multi-source content aggregation
- Coherent summary generation
- Source consolidation and attribution

**RootCauseAgent** - Specialized troubleshooting
- Log analysis and error identification
- Problem decomposition
- Solution recommendation

**StandardResearchAgent** - Basic web research
- Single-query web search
- Content summarization
- Source validation

#### Tool System
**Function-Based Tools:**
```python
@tool
def search_web(query: str, max_results: int = 5) -> str:
    """Search the web for information"""
    # Implementation
```

**Tool Categories:**
- **Content Tools**: KB formatting and structure
- **Analysis Tools**: Log analysis and debugging
- **Search Tools**: Web research and fact-checking
- **Formatting Tools**: HTML/Markdown generation

### 4. Research Job Management

#### Asynchronous Processing Architecture
**Job Lifecycle:**
1. **Job Creation** - Immediate job ID return
2. **Background Execution** - FastAPI background tasks
3. **Status Updates** - WebSocket notifications
4. **Result Delivery** - Structured output with sources

**Job Types:**
- **Standard Research**: Single-agent web search
- **Deep Research**: Multi-stage process (planning → searching → synthesis)
- **Root Cause Analysis**: Specialized troubleshooting workflow
- **KB Article Generation**: Structured KB content creation

#### WebSocket Implementation
**Real-time Features:**
- Connection health monitoring (ping/pong)
- Automatic reconnection handling
- Progress updates with detailed status
- Result delivery with confirmation
- Error handling and recovery

**WebSocket Endpoints:**
```
ws://localhost:8000/ws/research/{job_id}    # Research jobs
ws://localhost:8000/ws/rootcause/{job_id}   # Root cause analysis
ws://localhost:8000/ws/kbit/{job_id}        # KB article generation
```

### 5. Data Models and Validation

#### Pydantic Model Structure
**Request/Response Models:**
- Complete API contract definition
- Automatic validation and serialization
- Type-safe data handling
- Comprehensive error reporting

**Key Model Categories:**
```python
# API Models
class ResearchRequest(BaseModel):
    query: str
    max_results: int = 5

class ResearchResponse(BaseModel):
    job_id: str
    status: str
    results: Optional[List[SearchResult]]

# Job Status Models
class JobStatus(BaseModel):
    job_id: str
    status: str
    progress: int
    message: str
    created_at: datetime
```

#### Structured Output Management
- **Consistent formatting** for AI responses
- **Source attribution** with URL validation
- **HTML/Markdown** content generation
- **Error handling** with detailed messages

### 6. Service Layer

#### Clean Architecture Implementation
**Layer Separation:**
- **API Layer**: FastAPI routers and endpoint handlers
- **Service Layer**: Business logic in job managers and engines
- **AI Layer**: Agent orchestration and tool execution
- **Data Layer**: Model definitions and validation

**Cross-Cutting Concerns:**
- Comprehensive logging throughout all layers
- Error handling with proper exception propagation
- Async/await patterns for I/O operations
- Resource cleanup and connection management

### 7. Error Handling

#### Robust Error Management
**Exception Hierarchy:**
```python
class KBDojoException(Exception):
    """Base exception for KBDojo"""

class AgentExecutionError(KBDojoException):
    """Agent execution failed"""

class JobNotFoundError(KBDojoException):
    """Job not found"""
```

**Error Handling Patterns:**
- Timeout handling for long-running operations
- WebSocket connection error recovery
- Graceful degradation for AI service failures
- Client-friendly error message formatting

### 8. Development Setup

#### Environment Configuration
**Required Environment Variables:**
```bash
OPENAI_API_KEY=your_api_key_here
ENVIRONMENT=development
LOG_LEVEL=DEBUG
```

**Development Commands:**
```bash
# Start server
cd backend && python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

# Code formatting
python -m black .
python -m flake8

# Testing
python -m pytest
```

#### Configuration Management
- Environment variable validation on startup
- OpenAI client configuration with retry logic
- CORS configuration for development and production
- Logging configuration with multiple handlers

## Key Features

### 1. Agent System
- **Registry-based agent management** with lazy loading
- **Configuration-driven setup** for consistent behavior
- **Tool integration** with function decorators
- **Context sharing** across agent interactions

### 2. Real-time Communication
- **WebSocket support** for live updates
- **Health monitoring** with ping/pong
- **Automatic reconnection** handling
- **Fallback mechanisms** for connection failures

### 3. Research Capabilities
- **Multi-stage research** with planning and synthesis
- **Web search integration** with result filtering
- **Source attribution** and citation management
- **Structured output** with HTML formatting

### 4. Scalable Architecture
- **Asynchronous processing** for long-running tasks
- **Background job execution** with status tracking
- **Modular design** for easy extension
- **Type safety** with comprehensive validation

## Getting Started for New Developers

### 1. Setup
```bash
cd backend
pip install -r requirements.txt
export OPENAI_API_KEY=your_key_here
python -m uvicorn app.main:app --reload
```

### 2. Key Files to Understand
- `app/main.py` - Application entry point and configuration
- `app/ai/kbdojo_agents/registry.py` - Agent registration system
- `app/api/research/async_research.py` - Research job orchestration
- `app/api/common/models.py` - Data model definitions

### 3. Development Workflow
1. **Create agents** in `app/ai/kbdojo_agents/`
2. **Add tools** in `app/ai/tools/`
3. **Define APIs** in appropriate `app/api/` modules
4. **Add models** in `app/models/` or `app/api/common/models.py`

### 4. Testing
- **Manual testing** via FastAPI auto-generated docs at `/docs`
- **WebSocket testing** using browser developer tools or WebSocket clients
- **Agent testing** through API endpoints with comprehensive logging

## Architecture Decisions

1. **OpenAI Agent SDK**: Direct integration without wrappers for maximum flexibility
2. **Registry Pattern**: Decorator-based agent registration for easy extension
3. **Async-First**: Asynchronous processing throughout for better performance
4. **WebSocket Real-time**: Immediate feedback for long-running operations
5. **Pydantic Validation**: Comprehensive type safety and validation
6. **Modular Design**: Clear separation of concerns for maintainability

## Future Considerations

### Areas for Enhancement
1. **Persistence**: Database integration for job history and state
2. **Authentication**: User management and authorization system
3. **Rate Limiting**: API protection and usage monitoring
4. **Observability**: Metrics, tracing, and monitoring
5. **Testing**: Comprehensive test suite with mocking
6. **Caching**: Response caching for improved performance

This architecture provides a solid foundation for a knowledge base application with advanced AI capabilities, real-time updates, and significant room for future enhancements.