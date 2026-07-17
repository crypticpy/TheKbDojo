# KBDojo2 - AI-Powered Knowledge Base Editor

KBDojo2 is a modern, web-based knowledge base editor designed to streamline content creation with AI assistance. It features a rich text editor (Tiptap) integrated with OpenAI's Agent SDK for advanced tasks like research, analysis, content improvement, and specialized knowledge base operations.

![image](https://github.com/user-attachments/assets/66211939-a190-4866-9739-4509e0528177)

## ✨ Features

### Core Editing
- **Rich Text Editor**: Tiptap-powered WYSIWYG experience with custom KCS (Knowledge Centered Service) nodes
- **Custom Extensions**: Notes, warnings, notices, Mermaid diagrams, enhanced tables
- **Theme System**: Dark/light mode with ambient visual effects
- **Real-time Updates**: WebSocket-pushed job progress with automatic reconnection

### AI-Powered Assistance
- **Text Improvement**: Single and dual-mode text enhancement with multiple versions
- **Async Research Jobs**: Multi-stage research with planning, searching, and synthesis
- **Document Analysis**: Full document review and log analysis capabilities
- **KB Article Generation**: Structured knowledge base content creation
- **Root Cause Analysis**: Specialized troubleshooting workflows
- **Floating Toolbar**: Context-aware AI tools (citation, research, paraphrasing, summarization)

### Real-time Features
- **Job Management**: Visual tracking of long-running AI operations
- **WebSocket Updates**: Live progress notifications with automatic reconnection
- **Status Monitoring**: Health checks and connection management
- **Research Panel**: Dedicated interface for managing research jobs

### Agent System
- **Dual AI Providers**: OpenAI (Agents SDK) or Azure OpenAI (with Bing grounding) behind one provider-agnostic API
- **Multi-Agent Workflows**: Specialized agents for different tasks
- **Tool Integration**: Web search, content analysis, and formatting tools
- **Context Management**: Shared state across agent interactions

### External Context Connectors
- **ServiceNow**: fetch/search incidents, attach them as AI context, publish generated articles back as KB drafts
- **Registry-driven**: connectors are discovered at runtime via `GET /api/connectors`; adding one requires no router or UI changes
- **Hardened by design**: server-side credentials only, HTTPS/allowlist/private-IP guards, prompt-injection-aware context assembly (Jira ships as a second reference connector)

## 🛠️ Tech Stack

### Frontend (Next.js 14)
| Component | Technology | Purpose |
|-----------|------------|---------|
| **Framework** | Next.js 14 (React 18) | Modern web framework with App Router |
| **UI Library** | Chakra UI + Tailwind CSS | Component library and utility styling |
| **Editor** | Tiptap (ProseMirror) | Rich text editing with extensions |
| **State** | Custom Hooks | Modular state management |
| **Real-time** | WebSocket + JobManager | Live updates and job tracking |
| **HTTP Client** | Axios | API communication with proxy pattern |

### Backend (FastAPI)
| Component | Technology | Purpose |
|-----------|------------|---------|
| **Framework** | FastAPI (Python 3.11+) | Async web framework with auto-docs |
| **AI Engine** | OpenAI Agents SDK / Azure OpenAI | Dual-provider agent orchestration |
| **Validation** | Pydantic | Data models and request validation |
| **HTTP Client** | HTTPX | Async external API calls |
| **Real-time** | WebSocket + AsyncIO | Live job updates and communication |
| **Background Jobs** | AsyncIO job registry | Long-running job processing (in-memory, no DB) |

## 🚀 Getting Started

### Prerequisites
- **Docker**: For containerized deployment (recommended)
- **Node.js 20+**: For frontend development
- **Python 3.11+**: For backend development
- **OpenAI API Key** (or Azure OpenAI credentials): Required for AI functionality

### Quick Start (Docker)

1. **Clone and configure:**
   ```bash
   git clone https://github.com/crypticpy/TheKbDojo.git
   cd KBDojo2
   cp .env.example .env
   # Edit .env and add your OPENAI_API_KEY
   ```

2. **Build & run with Docker:**
   ```bash
   docker build -t kbdojo/app:dev .
   docker run --rm -p 3000:3000 -p 8000:8000 --env-file .env kbdojo/app:dev
   ```
   The backend expects `OPENAI_API_KEY` in the environment; without it, AI endpoints log a warning and degrade gracefully. If you already have something bound to port 3000 or 8000, stop that container first (`docker ps` → `docker stop <name>`).

3. **Access the application:**
   Open `http://localhost:3000`

### Development Setup

For development with hot reload and debugging:

1. **Start all services:**
   ```bash
   python run_dev.py
   ```

2. **Or run services separately:**
   ```bash
   # Backend
   cd backend && python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
   
   # Frontend (new terminal)
   cd frontend && npm run dev
   ```

3. **Linting and formatting:**
   ```bash
   # Frontend
   cd frontend && npm run lint
   
   # Backend
   cd backend && python -m black . && python -m flake8
   ```

## 📁 Project Structure

```
KBDojo2/
├── README.md                    # This file
├── CLAUDE.md                    # Architecture, development guidelines, and commands
├── DOCKER.md                    # Single-container build and run guide
├── run_dev.py                   # Development server startup script
├── frontend/                    # Next.js application
│   ├── src/
│   │   ├── app/                # Next.js App Router
│   │   ├── components/         # React components
│   │   │   ├── KBEditor/       # Main editor system
│   │   │   ├── toolbar/        # Toolbar components
│   │   │   └── tiptap-extensions/ # Custom Tiptap extensions
│   │   ├── pages/api/          # API proxy routes
│   │   └── services/           # Job management and WebSocket
│   ├── package.json
│   └── next.config.mjs         # Next.js configuration
├── backend/                     # FastAPI application
│   ├── app/
│   │   ├── main.py             # Application entry point
│   │   ├── api/                # API route handlers
│   │   │   ├── ai/             # Smart AI router (all /api/ai endpoints)
│   │   │   ├── common/         # Job registry, shared models, WebSocket utils
│   │   │   └── uploads/        # File/image uploads
│   │   ├── ai/                 # OpenAI agent engine
│   │   │   ├── kbdojo_agents/  # Agent implementations
│   │   │   └── tools/          # Agent tools
│   │   ├── ai_azure/           # Azure OpenAI engine (Bing grounding)
│   │   ├── connectors/         # External context sources (ServiceNow, Jira)
│   │   ├── services/           # AI provider selection (service factory)
│   │   └── models/             # Data models
│   └── requirements.txt        # Python dependencies
└── docs/archive/               # Historical point-in-time planning docs
```

## 📚 Documentation

### For Developers
- **[CLAUDE.md](CLAUDE.md)**: Architecture overview, development commands, and guidelines
- **[DOCKER.md](DOCKER.md)**: Building and running the single-container image

### For Architecture
- **[docs/archive/](docs/archive/)**: Historical point-in-time planning and tracker docs (may be stale)

## 🔧 Key Architecture Features

### Real-time Communication
- WebSocket connections for live job updates
- Automatic reconnection with exponential backoff
- Health monitoring with ping/pong heartbeat
- Fallback to polling for connection failures

### AI Agent System
- Registry-based agent management with lazy loading
- Multi-agent workflows for complex tasks
- Tool integration with function decorators
- Context sharing across agent interactions

### Job Management
- Asynchronous background processing
- Visual progress tracking with status updates
- Job history and result management
- Error handling and recovery mechanisms

### State Management
- Hook-based architecture without external libraries
- Publisher-subscriber pattern for UI updates
- Persistent state across component lifecycle
- Type-safe data handling throughout

## ⚙️ Environment Variables

One root `.env` serves both stacks — see [.env.example](.env.example) for the full list.

```env
# Provider selection: unset/false = OpenAI, true = Azure OpenAI
USE_AZURE_AI=false

# OpenAI path
OPENAI_API_KEY=sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

# Azure path: endpoint/key (or Azure AD), API version, per-model
# deployment names, and Bing grounding — see .env.example

# External context connectors (ServiceNow, Jira) — instance URLs and
# credentials are server-side only; see .env.example (CONNECTORS_*,
# SERVICENOW_*, JIRA_*)

# Optional
ENVIRONMENT=development
LOG_LEVEL=DEBUG
```

## 🔮 Current State & Future Plans

KBDojo2 is currently in a stable state with comprehensive AI capabilities and real-time features. The architecture is designed to support:

- **Database Integration**: Persistent job history and user management
- **Authentication System**: User accounts and authorization
- **Enhanced Monitoring**: Metrics, tracing, and observability
- **Testing Framework**: Comprehensive test coverage
- **Performance Optimization**: Caching and rate limiting

## 🤝 Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, conventions, and PR expectations, and [CLAUDE.md](CLAUDE.md) for the architecture overview. Security issues should go through [SECURITY.md](SECURITY.md) — please don't open public issues for vulnerabilities.

Note that KBDojo2 currently has **no authentication and no database** — see [SECURITY.md](SECURITY.md) before deploying it anywhere untrusted users can reach.

## 📜 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
