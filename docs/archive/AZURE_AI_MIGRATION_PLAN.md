# Azure AI Service Parallel Implementation Plan

## Executive Summary
This document outlines the comprehensive plan to implement Azure AI services in parallel with the existing OpenAI implementation in the KB Dojo application. The goal is to maintain complete separation between the two service providers while enabling seamless switching via configuration.

## Current State Analysis

### Existing AI Features
The application currently uses OpenAI services for the following features:

#### 1. Responses API Endpoints
- **Improve Text** (`/api/responses/improve`) - Text enhancement and rewriting
- **Dual Improve** (`/api/responses/dual-improve`) - Parallel improvement suggestions
- **Async Improve** (`/api/responses/async-improve`) - Asynchronous text improvement
- **Rewrite** (`/api/responses/rewrite`) - Complete text rewriting

#### 2. Research Endpoints  
- **Standard Research** (`/api/research/standard`) - Basic research with sources
- **Async Research** (`/api/research/async-research`) - Long-running research jobs
- **KB-IT** (`/api/research/kb-it`) - ServiceNow KB article generation

#### 3. Agent-Based Features
- **Agent Actions** (`/api/agents/actions`) - Agent task execution
- **Analyze** (`/api/agents/analyze`) - Log and data analysis
- **Review** (`/api/agents/review`) - Document review and feedback
- **Root Cause Analysis** (`/api/agents/rootcause/*`) - Incident analysis

#### 4. Registered Agents
- `kb_dojo_agent` - Main orchestrator agent
- `kb_it_agent` - KB article creation specialist
- `query_planner_agent` - Research query planning
- `issue_breakdown_agent` - Problem decomposition
- `synthesizer_agent` - Information synthesis
- `root_cause_agent` - Root cause analysis

### Technology Stack
- **Backend**: FastAPI with Python 3.12
- **AI SDKs**: 
  - openai>=1.78.0 (Chat/Responses API)
  - openai-agents>=0.2.8 (Agent framework)
- **Frontend**: Next.js 14 with TypeScript
- **Real-time**: WebSockets for job updates

## Azure Migration Architecture

### 1. Configuration Management

#### Environment Variables
```bash
# Service Selection
USE_AZURE_AI=true|false                    # Master switch for Azure vs OpenAI

# Azure OpenAI Configuration
AZURE_OPENAI_ENDPOINT=https://your-resource.openai.azure.com/
AZURE_OPENAI_API_KEY=your-api-key         # For key-based auth
AZURE_OPENAI_API_VERSION=2024-05-01-preview
AZURE_OPENAI_DEPLOYMENT_PREFIX=kbdojo     # Prefix for deployment names

# Azure Model Deployments (mapped in Azure portal)
AZURE_DEPLOYMENT_GPT4O=kbdojo-gpt-4o
AZURE_DEPLOYMENT_GPT5=kbdojo-gpt-5
AZURE_DEPLOYMENT_GPT5_MINI=kbdojo-gpt-5-mini

# Azure AD Authentication (optional, for production)
AZURE_AD_TENANT_ID=your-tenant-id
AZURE_AD_CLIENT_ID=your-client-id
AZURE_AD_CLIENT_SECRET=your-client-secret
AZURE_USE_MANAGED_IDENTITY=false          # For Azure App Service

# Azure AI Services
AZURE_BING_SEARCH_KEY=your-bing-key       # For grounding
AZURE_BING_SEARCH_ENDPOINT=https://api.bing.microsoft.com/
```

### 2. Directory Structure

```
backend/app/
├── ai/                              # Current OpenAI implementation (unchanged)
│   ├── engine.py
│   ├── context.py
│   ├── kbdojo_agents/
│   └── tools/
│
├── ai_azure/                        # NEW: Azure parallel implementation
│   ├── __init__.py
│   ├── config.py                   # Azure configuration management
│   ├── client.py                   # Azure OpenAI client initialization
│   ├── engine.py                   # Azure agent runtime engine
│   ├── context.py                  # Azure-specific context
│   ├── agents/                     # Azure agent implementations
│   │   ├── __init__.py
│   │   ├── base.py                 # Azure agent base configuration
│   │   ├── registry.py             # Azure agent registry
│   │   ├── kb_it_agent.py         # Azure KB-IT implementation
│   │   ├── research_agent.py      # Azure research agent
│   │   ├── query_planner.py       # Azure query planning
│   │   ├── synthesizer.py         # Azure synthesis agent
│   │   ├── issue_breakdown.py     # Azure issue analysis
│   │   └── root_cause.py          # Azure RCA agent
│   └── tools/                      # Azure-specific tools
│       ├── __init__.py
│       ├── bing_search.py         # Bing Search grounding
│       ├── analysis_tools.py      # Azure analysis tools
│       └── content_tools.py       # Azure content tools
│
├── services/                        # NEW: Service abstraction layer
│   ├── __init__.py
│   ├── ai_service_factory.py      # Factory for service selection
│   ├── base.py                    # Abstract service interface
│   ├── openai_service.py          # OpenAI service wrapper
│   └── azure_service.py           # Azure service wrapper
│
└── api/
    ├── common/                      # Shared utilities (unchanged)
    ├── openai/                      # MOVED: OpenAI-specific endpoints
    │   ├── responses/
    │   ├── research/
    │   └── agents/
    ├── azure/                       # NEW: Azure-specific endpoints
    │   ├── __init__.py
    │   ├── responses/
    │   │   ├── improve.py
    │   │   ├── async_improve.py
    │   │   └── rewrite.py
    │   ├── research/
    │   │   ├── standard.py
    │   │   ├── async_research.py
    │   │   └── kb_it.py
    │   └── agents/
    │       ├── actions.py
    │       ├── analyze.py
    │       ├── review.py
    │       └── rootcause/
    └── ai/                          # MODIFIED: Smart router layer
        ├── __init__.py              # Service-agnostic routing
        └── router.py                # Delegates to OpenAI or Azure
```

### 3. Service Abstraction Design

#### Base Service Interface
```python
# backend/app/services/base.py
from abc import ABC, abstractmethod
from typing import Any, AsyncIterator

class AIServiceBase(ABC):
    @abstractmethod
    async def improve_text(self, text: str, prompt: str) -> str:
        pass
    
    @abstractmethod
    async def run_agent(self, agent_name: str, input: str) -> tuple[str, list]:
        pass
    
    @abstractmethod
    async def stream_response(self, prompt: str) -> AsyncIterator[str]:
        pass
```

#### Service Factory
```python
# backend/app/services/ai_service_factory.py
import os
from .openai_service import OpenAIService
from .azure_service import AzureAIService

def get_ai_service():
    """Returns appropriate AI service based on configuration."""
    if os.getenv("USE_AZURE_AI", "false").lower() == "true":
        return AzureAIService()
    return OpenAIService()
```

### 4. Azure Implementation Details

#### Azure Client Initialization
```python
# backend/app/ai_azure/client.py
from azure.identity import DefaultAzureCredential, ClientSecretCredential
from openai import AzureOpenAI
import os

def get_azure_client():
    """Initialize Azure OpenAI client with appropriate authentication."""
    
    # Choose authentication method
    if os.getenv("AZURE_USE_MANAGED_IDENTITY") == "true":
        # Use managed identity (for Azure App Service)
        credential = DefaultAzureCredential()
        client = AzureOpenAI(
            azure_endpoint=os.getenv("AZURE_OPENAI_ENDPOINT"),
            azure_ad_token_provider=credential.get_token,
            api_version=os.getenv("AZURE_OPENAI_API_VERSION")
        )
    elif os.getenv("AZURE_AD_CLIENT_ID"):
        # Use service principal
        credential = ClientSecretCredential(
            tenant_id=os.getenv("AZURE_AD_TENANT_ID"),
            client_id=os.getenv("AZURE_AD_CLIENT_ID"),
            client_secret=os.getenv("AZURE_AD_CLIENT_SECRET")
        )
        client = AzureOpenAI(
            azure_endpoint=os.getenv("AZURE_OPENAI_ENDPOINT"),
            azure_ad_token_provider=credential.get_token,
            api_version=os.getenv("AZURE_OPENAI_API_VERSION")
        )
    else:
        # Fall back to API key
        client = AzureOpenAI(
            azure_endpoint=os.getenv("AZURE_OPENAI_ENDPOINT"),
            api_key=os.getenv("AZURE_OPENAI_API_KEY"),
            api_version=os.getenv("AZURE_OPENAI_API_VERSION")
        )
    
    return client
```

#### Azure Agent Configuration
```python
# backend/app/ai_azure/agents/base.py
from dataclasses import dataclass
from typing import Any, Optional

@dataclass
class AzureAgentConfig:
    name: str
    instructions: str
    deployment_name: str  # Azure deployment instead of model
    temperature: float = 0.7
    use_bing_grounding: bool = False
    bing_search_params: Optional[dict] = None
    use_prompt_flow: bool = False
    prompt_flow_id: Optional[str] = None
```

### 5. API Endpoint Strategy

#### Router Pattern
```python
# backend/app/api/ai/router.py
from fastapi import APIRouter, Depends
from ...services.ai_service_factory import get_ai_service

router = APIRouter()

@router.post("/improve")
async def improve_text(
    request: ImproveRequest,
    ai_service = Depends(get_ai_service)
):
    """Service-agnostic text improvement endpoint."""
    return await ai_service.improve_text(
        text=request.selected_text,
        prompt=request.prompt
    )
```

### 6. Frontend Updates

#### API Client Configuration
```typescript
// frontend/src/lib/api-client.ts
export class APIClient {
  private baseUrl: string;
  
  constructor() {
    // Determine base URL based on configuration
    const useAzure = process.env.NEXT_PUBLIC_USE_AZURE_AI === 'true';
    this.baseUrl = useAzure ? '/api/azure' : '/api/openai';
  }
  
  async improveText(text: string, prompt: string) {
    return fetch(`${this.baseUrl}/improve`, {
      method: 'POST',
      body: JSON.stringify({ text, prompt })
    });
  }
}
```

## Implementation Phases

### Phase 1: Foundation Setup (Days 1-3)
- [ ] Create `ai_azure/` directory structure
- [ ] Implement Azure client initialization with auth options
- [ ] Add Azure configuration to `.env.example`
- [ ] Create service abstraction base classes
- [ ] Implement service factory pattern
- [ ] Set up Azure SDK dependencies

### Phase 2: Core Azure Services (Days 4-7)
- [ ] Implement Azure engine with responses API
- [ ] Create Azure agent base configuration
- [ ] Port WebSearchTool to Bing Search grounding
- [ ] Implement Azure-specific error handling
- [ ] Create Azure response formatters
- [ ] Add Azure cost tracking utilities

### Phase 3: Agent Migration (Week 2)
- [ ] Port KB-IT agent to Azure
- [ ] Migrate research agents
- [ ] Implement query planner for Azure
- [ ] Port synthesizer agent
- [ ] Migrate root cause analysis
- [ ] Test agent registry and initialization

### Phase 4: API Layer Refactoring (Week 3)
- [ ] Move current endpoints to `/api/openai/`
- [ ] Create parallel `/api/azure/` endpoints
- [ ] Implement smart router in `/api/ai/`
- [ ] Update WebSocket handlers for Azure
- [ ] Modify job management for dual service
- [ ] Update frontend API routes

### Phase 5: Testing & Documentation (Week 4)
- [ ] Create Azure-specific test suites
- [ ] Performance benchmarking
- [ ] Cost analysis and optimization
- [ ] Update API documentation
- [ ] Create deployment guides
- [ ] Azure App Service configuration

### Phase 6: Production Readiness (Week 5)
- [ ] Security review
- [ ] Load testing
- [ ] Monitoring setup
- [ ] Failover configuration
- [ ] Final documentation
- [ ] Deployment to Azure

## Key Technical Considerations

### Model Mapping
| OpenAI Model | Azure Deployment | Notes |
|-------------|------------------|-------|
| gpt-4o | kbdojo-gpt-4o | Standard deployment |
| gpt-5 | kbdojo-gpt-5 | Via Model Router |
| gpt-5-mini | kbdojo-gpt-5-mini | Cost-optimized |

### API Differences
| Feature | OpenAI | Azure |
|---------|--------|-------|
| Endpoint | api.openai.com | {resource}.openai.azure.com |
| Auth | API Key | API Key or Azure AD |
| Models | Direct names | Deployment names |
| Search | WebSearchTool | Bing Grounding |
| Streaming | SSE | SSE with Azure format |

### Error Handling
```python
# Azure-specific error codes to handle
AZURE_ERROR_MAPPING = {
    "DeploymentNotFound": "Model deployment not available",
    "QuotaExceeded": "Azure quota limit reached",
    "AuthenticationFailed": "Azure AD authentication failed",
    "ContentFiltered": "Content blocked by Azure filters"
}
```

## Testing Strategy

### Unit Tests
- Separate test suites for Azure and OpenAI
- Mock Azure SDK responses
- Test authentication methods
- Validate deployment name resolution

### Integration Tests
- Test service factory selection
- Validate endpoint routing
- Test WebSocket compatibility
- Verify response format consistency

### Performance Tests
- Compare latency between services
- Measure token usage differences
- Cost analysis per operation
- Concurrent request handling

## Deployment Configuration

### Azure App Service
```yaml
# azure-app-service.yml
runtime: python:3.12
env_variables:
  USE_AZURE_AI: "true"
  AZURE_USE_MANAGED_IDENTITY: "true"
  AZURE_OPENAI_ENDPOINT: "@Microsoft.KeyVault(SecretUri=...)"
```

### Docker Configuration
```dockerfile
# Dockerfile with Azure support
ENV USE_AZURE_AI=${USE_AZURE_AI:-false}
ENV AZURE_OPENAI_ENDPOINT=${AZURE_OPENAI_ENDPOINT}
ENV AZURE_OPENAI_API_VERSION=${AZURE_OPENAI_API_VERSION:-2024-05-01-preview}
```

## Risk Mitigation

### Technical Risks
1. **SDK Compatibility**: Use azure-openai SDK alongside openai SDK
2. **Response Format Differences**: Create adapters for response normalization
3. **Rate Limiting**: Implement Azure-specific throttling
4. **Authentication Complexity**: Support multiple auth methods

### Operational Risks
1. **Service Switching**: Implement gradual rollout with feature flags
2. **Cost Management**: Add Azure cost monitoring
3. **Performance Degradation**: Implement service health checks
4. **Data Residency**: Ensure Azure region compliance

## Success Metrics

### Technical Metrics
- [ ] All endpoints functional with Azure
- [ ] Response time within 10% of OpenAI
- [ ] 100% test coverage for Azure paths
- [ ] Zero breaking changes to existing code

### Business Metrics
- [ ] Cost reduction vs OpenAI pricing
- [ ] Improved latency for target regions
- [ ] Enhanced security with Azure AD
- [ ] Compliance with data sovereignty

## Maintenance Plan

### Regular Tasks
- Monitor Azure service health
- Update SDK versions quarterly
- Review and optimize deployments
- Audit authentication tokens
- Analyze usage patterns

### Documentation Updates
- API reference for Azure endpoints
- Deployment guides
- Troubleshooting guides
- Cost optimization tips
- Security best practices

## Conclusion

This parallel implementation approach ensures:
1. **Zero disruption** to existing OpenAI functionality
2. **Clean separation** of service providers
3. **Easy switching** via configuration
4. **Gradual migration** capability
5. **Full feature parity** between services

The modular design allows teams to develop and test Azure integration while maintaining production stability with OpenAI, providing a risk-free migration path to Azure AI services.