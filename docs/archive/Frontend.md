# KBDojo2 Frontend Architecture

## Overview
KBDojo2 is a Next.js 14 application built with TypeScript that provides an AI-powered knowledge base editor. The frontend integrates with a Python FastAPI backend to provide real-time AI assistance, research capabilities, and document processing.

## Tech Stack

### Core Framework
- **Next.js 14** - React framework with App Router
- **React 18** - UI library
- **TypeScript** - Type safety (`strict: false` configuration)

### UI & Styling
- **Chakra UI** - Component library with theme system
- **Tailwind CSS** - Utility-first CSS framework with typography plugin
- **Framer Motion** - Animation library
- **React Icons** - Icon library

### Rich Text Editor
- **Tiptap** - Modern rich text editor framework
  - StarterKit, Image, Link, Table extensions
  - Custom KCS (Knowledge Centered Service) nodes
  - Mermaid diagram support
  - Code block highlighting

### State Management & API
- **Axios** - HTTP client for API requests
- **Custom hooks** - Local state management pattern
- **WebSocket** - Real-time communication for job status
- **React Toastify** - Notification system

## Project Structure

```
frontend/src/
├── app/                    # Next.js App Router
│   ├── layout.tsx         # Root layout with providers
│   └── page.tsx           # Main application page
├── components/            # Reusable components
│   ├── KBEditor/         # Main editor component system
│   │   ├── components/   # Editor-specific components
│   │   ├── hooks/        # Custom hooks
│   │   ├── types/        # TypeScript definitions
│   │   └── utils/        # Utility functions
│   ├── toolbar/          # Toolbar components
│   ├── modals/           # Modal dialogs
│   ├── tiptap-extensions/ # Custom Tiptap extensions
│   └── incident/         # Incident mode components
├── pages/api/            # API routes (proxy to backend)
├── services/             # Business logic services
└── styles/               # Global styles
```

## Key Components

### 1. KBEditor (`/components/KBEditor/index.tsx`)
**Main container component that orchestrates the entire editor experience**

**Responsibilities:**
- Manages editor state and selection tracking
- Coordinates AI operations (improve, research, analysis)
- Handles WebSocket job management
- Integrates all sub-components

**Key Features:**
- Persistent text selection across focus changes
- Real-time job status updates
- Ambient mode toggle for visual effects
- Comprehensive error handling

### 2. TiptapEditor (`/components/TiptapEditor.tsx`)
**Rich text editor built on Tiptap framework**

**Custom Extensions:**
- **KCS Nodes**: Custom blocks for notes, warnings, and notices
- **Mermaid Integration**: Diagram rendering with theme support
- **Enhanced Tables**: Advanced table functionality
- **Image/Link Support**: File upload and URL linking

**Features:**
- Theme-aware content rendering
- Keyboard shortcuts integration
- Selection tracking for AI tools
- Persistent content across sessions

### 3. AI Integration System

#### AIPanel (`/components/KBEditor/components/AIPanel.tsx`)
- User input for AI prompts
- Action buttons for different AI operations
- Status display and error handling
- History tracking for recent actions

#### FloatingToolbar (`/components/FloatingToolbar.tsx`)
- Context-aware vertical toolbar
- Always visible on right side
- Quick access to AI tools:
  - Citation generation
  - Research and fact-checking
  - Content paraphrasing
  - Text summarization

#### ResultsModal (`/components/KBEditor/components/ResultsModal.tsx`)
- Displays AI-generated content
- Supports multiple improvement versions
- Source attribution display
- Content insertion controls

### 4. Research Job System

#### WebSocket Integration (`/services/jobWebSocket.ts`)
- Real-time job status updates
- Automatic reconnection handling
- Ping/pong heartbeat mechanism
- Fallback to polling if WebSocket fails

#### JobManager (`/services/JobManager.ts`)
- Centralized job lifecycle management
- Publisher-subscriber pattern for UI updates
- Connection pooling and cleanup
- Error recovery mechanisms

#### Research Jobs Panel (`/components/KBEditor/components/ResearchJobs/`)
- Visual job tracking interface
- Progress indicators and status badges
- Job result preview and management
- Search query display and history

## API Integration

### Backend Proxy Pattern
All API routes in `/pages/api/` act as proxies to the backend, providing:
- Consistent error handling
- Request/response transformation
- CORS management
- Development/production environment handling

### API Endpoints
```
/api/ai/
├── improve.ts           # Text improvement
├── dual-improve.ts      # Multiple improvement versions
├── research.ts          # Synchronous research
├── async-research.ts    # Asynchronous research jobs
├── kb-it.ts            # KB article generation
├── analyzeLog.ts       # Log analysis
├── agent-action.ts     # Generic agent actions
└── full-document-review.ts # Document review
```

### WebSocket Connections
- Research jobs: `ws://localhost:8000/ws/research/{job_id}`
- Root cause analysis: `ws://localhost:8000/ws/rootcause/{job_id}`
- KB article generation: `ws://localhost:8000/ws/kbit/{job_id}`

## State Management

### Hook-Based Architecture
- **useResearchJobs** - Job tracking and management
- **useAPIActions** - API call orchestration
- **useModalEditor** - Modal state and content
- **useSearchQueryDisplay** - Search query management

### Data Flow
```
User Action → Hook → API Call → Backend → WebSocket → JobManager → UI Update
```

### State Persistence
- Editor content maintained across component lifecycle
- Selected text preserved during focus changes
- Job history stored until manual cleanup
- User preferences cached in localStorage

## Real-time Features

### WebSocket Implementation
- **Connection Management**: Automatic reconnection with exponential backoff
- **Message Handling**: Type-safe message parsing and routing
- **Status Updates**: Real-time job progress notifications
- **Health Monitoring**: Ping/pong heartbeat system

### Job Status Tracking
- Visual progress indicators
- Toast notifications for job completion
- Dedicated job management panel
- Real-time status updates

## Development

### Development Commands
```bash
npm run dev     # Start development server
npm run build   # Production build
npm run lint    # ESLint checking
npm run format  # Prettier formatting
```

### Configuration
- **Next.js Config**: API proxying and optimization
- **TypeScript**: Practical type safety with relaxed strict mode
- **Tailwind**: Typography plugin for rich text styling
- **Path Aliases**: `@/*` maps to `src/*`

### Key Development Patterns
- **Component Composition**: Modular, reusable components
- **Custom Hooks**: Encapsulated business logic
- **Error Boundaries**: Comprehensive error handling
- **Performance Optimization**: Memoization and lazy loading

## Theme System

### Chakra UI Integration
- Custom brand colors and variants
- Dark/light mode with system preference detection
- Glass morphism effects for ambient mode
- Consistent spacing and typography scales

### Ambient Mode
- Special visual effects and transparency
- Enhanced backdrop filters and animations
- Smooth transitions between modes
- Performance-optimized rendering

## Getting Started for New Developers

### 1. Setup
```bash
cd frontend
npm install
npm run dev
```

### 2. Key Files to Understand
- `src/app/layout.tsx` - Application root and providers
- `src/components/KBEditor/index.tsx` - Main editor component
- `src/services/JobManager.ts` - Job management system
- `src/pages/api/` - Backend API proxy routes

### 3. Development Workflow
1. Components go in `src/components/`
2. API routes in `src/pages/api/` (proxy to backend)
3. Hooks in component-specific `hooks/` directories
4. Styles using Tailwind classes with Chakra UI components

### 4. Testing Approach
- Manual testing in development environment
- Browser developer tools for debugging
- Network tab for API call monitoring
- WebSocket monitoring for real-time features

## Architecture Decisions

1. **Next.js App Router**: Modern routing with server components where beneficial
2. **Proxy Pattern**: Frontend API routes proxy to backend for consistent error handling
3. **Hook-Based State**: Modular state management without external libraries
4. **Real-time First**: WebSocket-based communication with polling fallback
5. **TypeScript Pragmatism**: Comprehensive typing with practical flexibility
6. **Component Composition**: Favor composition over inheritance for flexibility

This architecture provides a robust, scalable foundation for an AI-powered knowledge base editor with real-time collaboration capabilities and extensive customization options.