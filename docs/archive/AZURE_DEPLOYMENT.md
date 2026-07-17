# Azure Deployment Guide for KBDojo2

This guide provides step-by-step instructions for deploying KBDojo2 to Azure App Service using Azure Container Registry.

## Prerequisites

- Azure CLI installed and configured
- Docker installed locally
- Azure subscription with appropriate permissions
- OpenAI API key

## Architecture Overview

```
Azure Container Registry → Azure App Service
                          ├── Frontend (Next.js on port 3000)
                          └── Backend (FastAPI on port 8000)
```

## Step 1: Set Up Azure Resources

### 1.1 Create Resource Group

```bash
# Set your variables
RESOURCE_GROUP="rg-kbdojo"
LOCATION="eastus"
ACR_NAME="kbdojoregistry"  # Must be globally unique
APP_NAME="kbdojo-app"      # Must be globally unique

# Create resource group
az group create --name $RESOURCE_GROUP --location $LOCATION
```

### 1.2 Create Azure Container Registry

```bash
# Create ACR
az acr create \
  --resource-group $RESOURCE_GROUP \
  --name $ACR_NAME \
  --sku Basic \
  --admin-enabled true

# Get ACR credentials
az acr credential show --name $ACR_NAME --resource-group $RESOURCE_GROUP
```

### 1.3 Create App Service Plan

```bash
# Create App Service Plan (B1 or higher for containers)
az appservice plan create \
  --name "${APP_NAME}-plan" \
  --resource-group $RESOURCE_GROUP \
  --is-linux \
  --sku B2
```

## Step 2: Build and Push Docker Image

### 2.1 Build the Docker Image

```bash
# From the root of your KBDojo2 project
docker build -t kbdojo2:latest .

# Tag for ACR
docker tag kbdojo2:latest $ACR_NAME.azurecr.io/kbdojo2:latest
```

### 2.2 Push to Azure Container Registry

```bash
# Login to ACR
az acr login --name $ACR_NAME

# Push the image
docker push $ACR_NAME.azurecr.io/kbdojo2:latest
```

## Step 3: Create and Configure App Service

### 3.1 Create Web App

```bash
# Create the web app
az webapp create \
  --resource-group $RESOURCE_GROUP \
  --plan "${APP_NAME}-plan" \
  --name $APP_NAME \
  --deployment-container-image-name "$ACR_NAME.azurecr.io/kbdojo2:latest"
```

### 3.2 Configure App Settings

```bash
# Set environment variables
az webapp config appsettings set \
  --resource-group $RESOURCE_GROUP \
  --name $APP_NAME \
  --settings \
    OPENAI_API_KEY="<your-openai-api-key>" \
    ENVIRONMENT="production" \
    FRONTEND_URL="https://${APP_NAME}.azurewebsites.net" \
    PORT="3000" \
    WEBSITES_PORT="3000"
```

### 3.3 Configure Container Settings

```bash
# Enable container logging
az webapp log config \
  --resource-group $RESOURCE_GROUP \
  --name $APP_NAME \
  --docker-container-logging filesystem

# Set up continuous deployment from ACR
az webapp deployment container config \
  --resource-group $RESOURCE_GROUP \
  --name $APP_NAME \
  --enable-cd true
```

### 3.4 Configure ACR Access

```bash
# Get ACR credentials
ACR_USERNAME=$(az acr credential show --name $ACR_NAME --query username -o tsv)
ACR_PASSWORD=$(az acr credential show --name $ACR_NAME --query passwords[0].value -o tsv)

# Configure App Service to pull from ACR
az webapp config container set \
  --resource-group $RESOURCE_GROUP \
  --name $APP_NAME \
  --docker-custom-image-name "$ACR_NAME.azurecr.io/kbdojo2:latest" \
  --docker-registry-server-url "https://$ACR_NAME.azurecr.io" \
  --docker-registry-server-user $ACR_USERNAME \
  --docker-registry-server-password $ACR_PASSWORD
```

## Step 4: Configure Health Checks

```bash
# Configure health check path
az webapp config set \
  --resource-group $RESOURCE_GROUP \
  --name $APP_NAME \
  --health-check-path "/health"
```

## Step 5: Enable Application Insights (Optional)

```bash
# Create Application Insights
az monitor app-insights component create \
  --app "${APP_NAME}-insights" \
  --location $LOCATION \
  --resource-group $RESOURCE_GROUP \
  --application-type web

# Get the instrumentation key
INSTRUMENTATION_KEY=$(az monitor app-insights component show \
  --app "${APP_NAME}-insights" \
  --resource-group $RESOURCE_GROUP \
  --query instrumentationKey -o tsv)

# Add to app settings
az webapp config appsettings set \
  --resource-group $RESOURCE_GROUP \
  --name $APP_NAME \
  --settings APPINSIGHTS_INSTRUMENTATIONKEY=$INSTRUMENTATION_KEY
```

## Step 6: Verify Deployment

### 6.1 Check Application Status

```bash
# Check app status
az webapp show --resource-group $RESOURCE_GROUP --name $APP_NAME --query state -o tsv

# View logs
az webapp log tail --resource-group $RESOURCE_GROUP --name $APP_NAME
```

### 6.2 Test Endpoints

```bash
# Test health endpoint
curl https://$APP_NAME.azurewebsites.net/health

# Open in browser
open https://$APP_NAME.azurewebsites.net
```

## Continuous Deployment

### Option 1: Manual Update

```bash
# Build and push new version
docker build -t $ACR_NAME.azurecr.io/kbdojo2:latest .
docker push $ACR_NAME.azurecr.io/kbdojo2:latest

# Restart the app to pull latest image
az webapp restart --resource-group $RESOURCE_GROUP --name $APP_NAME
```

### Option 2: GitHub Actions

Add this workflow to `.github/workflows/azure-deploy.yml`:

```yaml
name: Deploy to Azure

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      
      - name: Login to Azure
        uses: azure/login@v1
        with:
          creds: ${{ secrets.AZURE_CREDENTIALS }}
      
      - name: Login to ACR
        uses: azure/docker-login@v1
        with:
          login-server: ${{ secrets.REGISTRY_LOGIN_SERVER }}
          username: ${{ secrets.REGISTRY_USERNAME }}
          password: ${{ secrets.REGISTRY_PASSWORD }}
      
      - name: Build and push
        run: |
          docker build -t ${{ secrets.REGISTRY_LOGIN_SERVER }}/kbdojo2:latest .
          docker push ${{ secrets.REGISTRY_LOGIN_SERVER }}/kbdojo2:latest
      
      - name: Deploy to App Service
        uses: azure/webapps-deploy@v2
        with:
          app-name: ${{ secrets.APP_NAME }}
          images: ${{ secrets.REGISTRY_LOGIN_SERVER }}/kbdojo2:latest
```

## Troubleshooting

### Common Issues

1. **Container fails to start**
   ```bash
   # Check container logs
   az webapp log tail --resource-group $RESOURCE_GROUP --name $APP_NAME
   ```

2. **CORS errors**
   - Verify FRONTEND_URL is set correctly
   - Check that WEBSITE_HOSTNAME is being picked up

3. **OpenAI API errors**
   - Verify OPENAI_API_KEY is set correctly
   - Check /health endpoint for status

4. **Port binding issues**
   - Ensure WEBSITES_PORT is set to 3000
   - Verify supervisor is running both services

### Useful Commands

```bash
# Restart app
az webapp restart --resource-group $RESOURCE_GROUP --name $APP_NAME

# View all app settings
az webapp config appsettings list --resource-group $RESOURCE_GROUP --name $APP_NAME

# SSH into container (if enabled)
az webapp ssh --resource-group $RESOURCE_GROUP --name $APP_NAME

# Download logs
az webapp log download --resource-group $RESOURCE_GROUP --name $APP_NAME
```

## Security Best Practices

1. **Use Azure Key Vault for secrets**
   ```bash
   # Store OpenAI key in Key Vault instead of app settings
   az keyvault secret set --vault-name <vault-name> --name openai-api-key --value <key>
   ```

2. **Enable managed identity**
   ```bash
   az webapp identity assign --resource-group $RESOURCE_GROUP --name $APP_NAME
   ```

3. **Restrict network access**
   ```bash
   # Add IP restrictions if needed
   az webapp config access-restriction add \
     --resource-group $RESOURCE_GROUP \
     --name $APP_NAME \
     --rule-name 'AllowOffice' \
     --priority 100 \
     --action Allow \
     --ip-address <office-ip>/32
   ```

## Cost Optimization

- Use **B2 App Service Plan** for testing (~$55/month)
- Use **P1V2 App Service Plan** for production (~$81/month)
- Enable **auto-scaling** for production workloads
- Use **Azure Front Door** for global distribution if needed

## Monitoring

- Check Application Insights for performance metrics
- Set up alerts for high error rates or slow response times
- Monitor container resource usage in Azure Portal

## Support

For issues specific to Azure deployment:
1. Check Azure Portal diagnostics
2. Review container logs
3. Verify all environment variables are set
4. Ensure the health endpoint returns 200 OK