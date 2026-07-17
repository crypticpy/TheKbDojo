# Azure AI Integration Guide

## Overview

The KB Dojo application now supports both OpenAI and Azure AI services through a seamless service abstraction layer. You can switch between providers using a single environment variable without any code changes.

## Quick Start

### 1. Choose Your Service Provider

Set the `USE_AZURE_AI` environment variable:

```bash
# For OpenAI (default)
USE_AZURE_AI=false

# For Azure AI
USE_AZURE_AI=true
```

### 2. Configure OpenAI (if USE_AZURE_AI=false)

```bash
OPENAI_API_KEY=sk-your-openai-api-key
```

### 3. Configure Azure AI (if USE_AZURE_AI=true)

```bash
# Required: Azure OpenAI endpoint
AZURE_OPENAI_ENDPOINT=https://your-resource.openai.azure.com/

# Choose authentication method:

# Option A: API Key (simplest)
AZURE_OPENAI_API_KEY=your-azure-api-key

# Option B: Service Principal
AZURE_AD_TENANT_ID=your-tenant-id
AZURE_AD_CLIENT_ID=your-client-id
AZURE_AD_CLIENT_SECRET=your-client-secret

# Option C: Managed Identity (for Azure App Service)
AZURE_USE_MANAGED_IDENTITY=true
```

## Architecture

### Service Abstraction Layer

```
┌─────────────────────────────────────┐
│         Application Code            │
└─────────────┬───────────────────────┘
              │
              ▼
┌─────────────────────────────────────┐
│      AI Service Factory             │
│   (Checks USE_AZURE_AI flag)        │
└──────┬──────────────┬───────────────┘
       │              │
       ▼              ▼
┌──────────────┐  ┌──────────────────┐
│ OpenAI       │  │ Azure AI         │
│ Service      │  │ Service          │
└──────────────┘  └──────────────────┘
```

### Directory Structure

```
backend/app/
├── ai/                    # OpenAI implementation
├── ai_azure/              # Azure AI implementation
│   ├── client.py          # Azure client initialization
│   ├── config.py          # Azure configuration
│   ├── context.py         # Azure execution context
│   ├── engine.py          # Azure agent engine
│   ├── agents/            # Azure agent definitions
│   └── tools/             # Azure-specific tools
├── services/              # Service abstraction
│   ├── base.py            # Abstract interface
│   ├── ai_service_factory.py  # Service selection
│   ├── openai_service.py  # OpenAI wrapper
│   └── azure_service.py   # Azure wrapper
└── api/
    └── ai/                # Smart router endpoints
        └── router.py      # Unified API routes
```

## API Endpoints

All endpoints automatically route to the configured service:

### Text Operations
- `POST /api/ai/improve` - Improve text
- `POST /api/ai/dual-improve` - Generate two versions
- `POST /api/ai/rewrite` - Rewrite text

### Research Operations
- `POST /api/ai/research` - Research topics
- `POST /api/ai/kb-it` - Create KB articles

### Analysis Operations
- `POST /api/ai/analyze-logs` - Analyze log files
- `POST /api/ai/root-cause-analysis` - Perform RCA

### Agent Operations
- `POST /api/ai/agent/{agent_name}` - Run specific agent
- `WS /api/ai/agent/{agent_name}/stream` - Stream agent responses

### Utility Operations
- `GET /api/ai/health` - Service health check
- `GET /api/ai/info` - Service information
- `GET /api/ai/models/{model_name}` - Model information

## Azure-Specific Features

### 1. Bing Search Grounding

Azure agents can use Bing Search for current information:

```python
# Automatically enabled for research agents
config = AzureAgentConfig(
    name="research_agent",
    use_bing_grounding=True,
    tools=["bing_search"]
)
```

### 2. Model Deployments

Azure uses deployment names instead of model names:

```bash
# Configure deployment mappings
AZURE_DEPLOYMENT_GPT4O=kbdojo-gpt-4o
AZURE_DEPLOYMENT_GPT5=kbdojo-gpt-5
AZURE_DEPLOYMENT_GPT5_MINI=kbdojo-gpt-5-mini
```

### 3. Cost Tracking

Azure context tracks token usage and estimates costs:

```python
context = AzureAIContext()
# After execution
print(f"Tokens used: {context.total_tokens}")
print(f"Estimated cost: ${context.estimated_cost:.4f}")
```

## Authentication Methods

### 1. API Key (Development)

Simplest method for development:

```bash
AZURE_OPENAI_API_KEY=your-api-key
```

### 2. Service Principal (Production)

For production environments:

```bash
AZURE_AD_TENANT_ID=your-tenant-id
AZURE_AD_CLIENT_ID=your-client-id
AZURE_AD_CLIENT_SECRET=your-client-secret
```

### 3. Managed Identity (Azure App Service)

Best for Azure deployments:

```bash
AZURE_USE_MANAGED_IDENTITY=true
# No credentials needed - handled by Azure
```

## Testing

### Run Azure Integration Tests

```bash
# Set test environment
export USE_AZURE_AI=true
export AZURE_OPENAI_ENDPOINT=https://test.openai.azure.com/
export AZURE_OPENAI_API_KEY=test-key

# Run tests
pytest backend/tests/test_azure_integration.py -v
```

### Test Service Switching

```python
from app.services import get_ai_service, reset_service
import os

# Use Azure
os.environ["USE_AZURE_AI"] = "true"
reset_service()
service = get_ai_service()
print(service.get_service_name())  # "Azure AI"

# Switch to OpenAI
os.environ["USE_AZURE_AI"] = "false"
reset_service()
service = get_ai_service()
print(service.get_service_name())  # "OpenAI"
```

## Deployment

### Local Development

1. Copy `.env.example` to `.env`
2. Configure your preferred service
3. Run the application:

```bash
python run_dev.py
```

### Azure App Service

1. Set configuration in App Settings:

```bash
az webapp config appsettings set \
  --resource-group myResourceGroup \
  --name myapp \
  --settings \
    USE_AZURE_AI=true \
    AZURE_OPENAI_ENDPOINT=https://myresource.openai.azure.com/ \
    AZURE_USE_MANAGED_IDENTITY=true
```

2. Deploy the application:

```bash
az webapp up --name myapp --resource-group myResourceGroup
```

### Docker

```dockerfile
# In Dockerfile
ENV USE_AZURE_AI=${USE_AZURE_AI:-false}
ENV AZURE_OPENAI_ENDPOINT=${AZURE_OPENAI_ENDPOINT}
```

```bash
# Run with Azure
docker run -e USE_AZURE_AI=true \
  -e AZURE_OPENAI_ENDPOINT=https://myresource.openai.azure.com/ \
  -e AZURE_OPENAI_API_KEY=key \
  myapp
```

## Monitoring

### Service Health

Check service health at any time:

```bash
curl http://localhost:8000/api/ai/health
```

Response:
```json
{
  "service": "Azure AI",
  "status": "healthy",
  "provider": "Azure AI",
  "configured": true,
  "endpoint": "https://myresource.openai.azure.com/"
}
```

### Token Usage

Monitor token usage in responses:

```json
{
  "output": "...",
  "context": {
    "total_tokens": 1500,
    "estimated_cost": 0.0225
  }
}
```

## Troubleshooting

### Common Issues

#### 1. Authentication Errors

**Error**: `AuthenticationFailed`

**Solution**: Check your Azure AD credentials or API key:
```bash
# Verify endpoint is correct
echo $AZURE_OPENAI_ENDPOINT

# Test with API key first
export AZURE_OPENAI_API_KEY=your-key
```

#### 2. Deployment Not Found

**Error**: `DeploymentNotFound`

**Solution**: Ensure deployments exist in Azure portal:
```bash
# Check deployment names match
AZURE_DEPLOYMENT_GPT4O=your-actual-deployment-name
```

#### 3. Rate Limiting

**Error**: `RequestRateTooLarge`

**Solution**: Implement retry logic or increase quotas in Azure portal.

#### 4. Service Not Switching

**Issue**: Still using wrong service after changing `USE_AZURE_AI`

**Solution**: Restart the application to reload configuration:
```bash
# Stop current process
# Update environment variable
export USE_AZURE_AI=true
# Restart
python run_dev.py
```

## Best Practices

### 1. Environment-Specific Configuration

Use different `.env` files for each environment:
- `.env.development` - Local development
- `.env.staging` - Staging environment
- `.env.production` - Production environment

### 2. Secure Credentials

Never commit credentials to source control:
- Use Azure Key Vault for production
- Use environment variables for local development
- Use managed identities when possible

### 3. Cost Optimization

For Azure:
- Use appropriate model deployments for each task
- Implement caching for repeated queries
- Monitor token usage regularly
- Set up cost alerts in Azure portal

### 4. Performance

- Cache service instances (automatic)
- Use streaming for long responses
- Implement request batching where appropriate
- Monitor latency metrics

## Migration Checklist

When migrating from OpenAI to Azure:

- [ ] Create Azure OpenAI resource
- [ ] Deploy required models
- [ ] Configure authentication method
- [ ] Update environment variables
- [ ] Test all endpoints with Azure
- [ ] Monitor costs and performance
- [ ] Update documentation
- [ ] Train team on Azure-specific features

## Support

For issues or questions:
1. Check the [Azure OpenAI documentation](https://docs.microsoft.com/azure/cognitive-services/openai/)
2. Review the [migration plan](AZURE_AI_MIGRATION_PLAN.md)
3. Check application logs for detailed error messages
4. Contact your Azure support team for Azure-specific issues