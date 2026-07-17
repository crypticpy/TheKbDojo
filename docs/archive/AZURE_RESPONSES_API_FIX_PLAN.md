# Azure OpenAI Responses API Compatibility Fix Plan

## Overview
This plan addresses compatibility issues between our Azure implementation and the Azure OpenAI Responses API, including GPT-5 model-specific requirements.

## Progress Tracker

### Phase 1: Configuration Updates
- [x] Update Azure API version configuration
- [x] Add Responses API endpoint support
- [x] Update environment variable defaults
- [x] Test configuration loading

### Phase 2: Client Updates
- [x] Create Responses API client method
- [x] Support both AzureOpenAI and OpenAI client approaches
- [x] Add client factory for model-specific clients
- [x] Test client initialization

### Phase 3: Service Implementation
- [x] Replace chat.completions with responses.create
- [x] Implement model-specific parameter handling
- [x] Remove unsupported parameters for GPT-5
- [x] Add new GPT-5 parameters (verbosity, reasoning_effort) - Note: Not supported yet
- [x] Test with GPT-4o model
- [x] Test with GPT-5 model

### Phase 4: Error Handling
- [ ] Add proper error handling for unsupported parameters
- [ ] Implement fallback mechanisms
- [ ] Add logging for debugging
- [ ] Test error scenarios

### Phase 5: Integration Testing
- [x] Test text improvement endpoint
- [ ] Test dual improvement endpoint
- [ ] Test research endpoints
- [ ] Test agent execution
- [ ] Test streaming responses
- [ ] Test async operations

## Detailed Implementation Plan

### 1. Configuration Updates

#### File: `backend/app/ai_azure/config.py`

**Changes Required:**
```python
# Update default API version
api_version: str = "preview"  # Changed from "2024-05-01-preview"

# Add Responses API configuration
use_responses_api: bool = True
responses_endpoint_suffix: str = "/openai/v1/"
```

**Rationale:**
- The "preview" API version provides access to latest features
- Responses API requires specific endpoint format

### 2. Client Creation Updates

#### File: `backend/app/ai_azure/client.py`

**Option A: Using AzureOpenAI Client**
```python
from openai import AzureOpenAI

client = AzureOpenAI(
    azure_endpoint=config.endpoint,
    api_key=config.api_key,
    api_version="preview"
)
```

**Option B: Using OpenAI Client with Azure Endpoint**
```python
from openai import OpenAI

client = OpenAI(
    api_key=config.api_key,
    base_url=f"{config.endpoint}/openai/v1/",
    default_query={"api-version": "preview"}
)
```

### 3. Model-Specific Parameter Handling

#### File: `backend/app/services/azure_service.py`

**GPT-4o Models (Traditional):**
```python
# Supports all traditional parameters
response = client.responses.create(
    model=deployment,
    input=user_input,  # Note: 'input' instead of 'messages'
    temperature=0.7,
    max_tokens=2000,
    top_p=0.9
)
```

**GPT-5 Models (Reasoning):**
```python
# No temperature, use verbosity instead
response = client.responses.create(
    model=deployment,
    input=user_input,
    verbosity="concise",  # or "verbose"
    reasoning_effort="medium"  # minimal/low/medium/high
)
```

### 4. Implementation Strategy

#### Step 1: Detect Model Type
```python
def is_reasoning_model(model: str) -> bool:
    """Check if model is a reasoning model (GPT-5 series)."""
    reasoning_models = ["gpt-5", "o3-mini", "o1", "o1-mini"]
    return any(rm in model.lower() for rm in reasoning_models)
```

#### Step 2: Create Model-Specific Request
```python
async def create_response(self, model: str, input_text: str, **kwargs):
    if is_reasoning_model(model):
        # GPT-5 parameters
        params = {
            "model": model,
            "input": input_text,
            "verbosity": kwargs.get("verbosity", "balanced"),
            "reasoning_effort": kwargs.get("reasoning_effort", "medium")
        }
    else:
        # GPT-4o parameters
        params = {
            "model": model,
            "input": input_text,
            "temperature": kwargs.get("temperature", 0.7),
            "max_tokens": kwargs.get("max_tokens", 2000)
        }
    
    return client.responses.create(**params)
```

### 5. Error Handling

#### Expected Errors and Solutions:

**Error 1: Unsupported parameter 'temperature'**
- Solution: Remove temperature for GPT-5 models
- Fallback: Use verbosity parameter instead

**Error 2: Deployment not found**
- Solution: Verify deployment names in Azure portal
- Fallback: Use default deployment naming convention

**Error 3: API version not supported**
- Solution: Use "preview" or latest preview version
- Fallback: Try "2025-04-01-preview"

### 6. Testing Checklist

#### Basic Connectivity Tests
- [ ] Load environment variables correctly
- [ ] Create Azure client successfully
- [ ] Authenticate with API key

#### Model-Specific Tests
- [ ] GPT-4o with temperature parameter
- [ ] GPT-5 without temperature parameter
- [ ] GPT-5 with verbosity parameter
- [ ] GPT-5 with reasoning_effort parameter

#### Endpoint Tests
- [ ] `/api/ai/improve` - Text improvement
- [ ] `/api/ai/dual-improve` - Dual improvement
- [ ] `/api/ai/research` - Research
- [ ] `/api/ai/kb-it` - KB article creation
- [ ] `/api/ai/agent/*` - Agent execution

#### Advanced Tests
- [ ] WebSocket streaming
- [ ] Async job processing
- [ ] Error recovery
- [ ] Service switching (OpenAI ↔ Azure)

## Environment Variables

Required updates to `.env`:
```bash
# Azure OpenAI Configuration
USE_AZURE_AI=true
AZURE_OPENAI_ENDPOINT=https://aph-cognitive-sandbox-openai-eastus2.openai.azure.com/
AZURE_OPENAI_API_KEY=0a90c93a1e9d40d6b6d51215bb019a25

# Model Deployments (must match Azure portal)
AZURE_DEPLOYMENT_GPT4O=gpt-4o
AZURE_DEPLOYMENT_GPT5=gpt-5

# API Configuration
AZURE_OPENAI_API_VERSION=preview  # or "2025-04-01-preview"
AZURE_USE_RESPONSES_API=true
```

## Implementation Order

1. **Start with configuration** - Update API version and add new config options
2. **Update client creation** - Ensure proper Responses API support
3. **Implement model detection** - Add logic to identify reasoning models
4. **Update service methods** - Replace chat.completions with responses.create
5. **Add error handling** - Handle unsupported parameter errors gracefully
6. **Test incrementally** - Test each change before moving to next

## Success Criteria

- [ ] Azure service starts without errors
- [ ] GPT-4o models work with traditional parameters
- [ ] GPT-5 models work without temperature parameter
- [ ] All endpoints return valid responses
- [ ] No "unsupported parameter" errors
- [ ] Streaming and async operations work
- [ ] Service can switch between OpenAI and Azure

## Rollback Plan

If issues occur:
1. Set `USE_AZURE_AI=false` to revert to OpenAI
2. Keep original files backed up
3. Test thoroughly in non-production first
4. Monitor logs for errors

## Notes

- The Responses API is in preview and may change
- Not all regions support all models
- Rate limits may differ from standard API
- Some features like web search are not available in Azure

## References

- [Azure OpenAI Responses API Documentation](https://learn.microsoft.com/en-us/azure/ai-foundry/openai/how-to/responses)
- [GPT-5 Reasoning Models](https://learn.microsoft.com/en-us/azure/ai-foundry/openai/how-to/reasoning)
- [API Version Lifecycle](https://learn.microsoft.com/en-us/azure/ai-foundry/openai/api-version-lifecycle)