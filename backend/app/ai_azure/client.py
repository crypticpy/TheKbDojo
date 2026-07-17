"""Azure OpenAI client helpers with multiple authentication modes."""

import logging
from dataclasses import dataclass
from importlib import import_module
from types import ModuleType

from fastapi import HTTPException
from openai import AsyncOpenAI, AzureOpenAI

from .config import AzureConfig, get_azure_config

logger = logging.getLogger(__name__)


@dataclass
class _AzureClientCache:
    openai: AzureOpenAI | None = None
    responses: AsyncOpenAI | None = None


_CLIENT_CACHE = _AzureClientCache()


def _lazy_import_identity() -> ModuleType:
    """Import azure.identity only when Azure AD auth is required."""

    try:
        module = import_module("azure.identity")
    except ImportError as exc:
        message = (
            "azure-identity package required for Azure AD authentication. "
            "Install with: pip install azure-identity"
        )
        raise ImportError(message) from exc

    for attr in ("DefaultAzureCredential", "ClientSecretCredential"):
        if not hasattr(module, attr):
            raise ImportError(f"azure-identity module missing required credential class: {attr}")

    return module


def get_azure_openai_client(config: AzureConfig | None = None) -> AzureOpenAI:
    """
    Get or create Azure OpenAI client instance.

    Args:
        config: Optional Azure configuration, will load if not provided

    Returns:
        AzureOpenAI: Configured Azure OpenAI client

    Raises:
        HTTPException: If client initialization fails
    """
    if _CLIENT_CACHE.openai:
        return _CLIENT_CACHE.openai

    if not config:
        try:
            config = get_azure_config()
        except ValueError as e:
            logger.error("Failed to load Azure configuration: %s", e)
            raise HTTPException(
                status_code=503,
                detail="Azure AI service not configured. Check environment variables.",
            ) from e

    try:
        client = _create_azure_client(config)
        _CLIENT_CACHE.openai = client
        logger.info("Azure OpenAI client initialized successfully")
        return client
    except Exception as e:
        logger.error("Failed to initialize Azure OpenAI client: %s", e)
        raise HTTPException(
            status_code=503, detail=f"Azure OpenAI client initialization failed: {e!s}"
        ) from e


def _create_azure_client(config: AzureConfig) -> AzureOpenAI:
    """
    Create Azure OpenAI client with appropriate authentication.

    Args:
        config: Azure configuration

    Returns:
        AzureOpenAI: Configured client instance
    """

    # Managed Identity authentication (for Azure App Service)
    if config.use_managed_identity:
        logger.info("Using Azure Managed Identity authentication")
        az_identity = _lazy_import_identity()

        credential = az_identity.DefaultAzureCredential()

        def get_token(*_, **__) -> str:
            """Token provider for Azure OpenAI SDK."""
            token = credential.get_token("https://cognitiveservices.azure.com/.default")
            return str(token.token)

        return AzureOpenAI(
            azure_endpoint=config.endpoint,
            azure_ad_token_provider=get_token,
            api_version=config.api_version,
        )

    # Service Principal authentication
    elif config.client_id and config.client_secret and config.tenant_id:
        logger.info("Using Azure Service Principal authentication")
        az_identity = _lazy_import_identity()

        credential = az_identity.ClientSecretCredential(
            tenant_id=config.tenant_id,
            client_id=config.client_id,
            client_secret=config.client_secret,
        )

        def get_token(*_, **__) -> str:
            """Token provider for Azure OpenAI SDK."""
            token = credential.get_token("https://cognitiveservices.azure.com/.default")
            return str(token.token)

        return AzureOpenAI(
            azure_endpoint=config.endpoint,
            azure_ad_token_provider=get_token,
            api_version=config.api_version,
        )

    # API Key authentication (simplest method)
    elif config.api_key:
        logger.info("Using Azure API Key authentication")
        return AzureOpenAI(
            azure_endpoint=config.endpoint, api_key=config.api_key, api_version=config.api_version
        )

    else:
        raise ValueError(
            "No authentication method configured. "
            "Set either AZURE_OPENAI_API_KEY or Azure AD credentials."
        )


def get_azure_client():
    """
    FastAPI dependency for Azure OpenAI client.

    Returns:
        AzureOpenAI: Configured client instance

    Raises:
        HTTPException: If client is not available
    """
    client = get_azure_openai_client()
    if not client:
        raise HTTPException(status_code=503, detail="Azure OpenAI client is not available")
    return client


def _responses_token_provider(config: AzureConfig):
    """Build an Entra ID token provider callable for the Responses client.

    The openai SDK accepts a ``Callable[[], str]`` as ``api_key`` and invokes it
    per request, so tokens refresh automatically.
    """
    az_identity = _lazy_import_identity()

    if config.use_managed_identity:
        logger.info("Responses client using Azure Managed Identity authentication")
        credential = az_identity.DefaultAzureCredential()
    elif config.client_id and config.client_secret and config.tenant_id:
        logger.info("Responses client using Azure Service Principal authentication")
        credential = az_identity.ClientSecretCredential(
            tenant_id=config.tenant_id,
            client_id=config.client_id,
            client_secret=config.client_secret,
        )
    else:
        raise ValueError(
            "No authentication method configured. "
            "Set either AZURE_OPENAI_API_KEY or Azure AD credentials."
        )

    def get_token() -> str:
        token = credential.get_token("https://cognitiveservices.azure.com/.default")
        return str(token.token)

    return get_token


def get_azure_responses_client(config: AzureConfig | None = None) -> AsyncOpenAI:
    """
    Get or create Azure Responses API client instance.

    Uses the async OpenAI client against the Azure v1 endpoint
    (https://<resource>.openai.azure.com/openai/v1/), which needs no api-version
    query parameter and supports the full Responses API surface.

    Args:
        config: Optional Azure configuration, will load if not provided

    Returns:
        AsyncOpenAI: Configured client for Responses API
    """
    if _CLIENT_CACHE.responses:
        return _CLIENT_CACHE.responses

    if not config:
        try:
            config = get_azure_config()
        except ValueError as e:
            logger.error("Failed to load Azure configuration: %s", e)
            raise HTTPException(
                status_code=503,
                detail="Azure AI service not configured. Check environment variables.",
            ) from e

    try:
        base_url = config.endpoint.rstrip("/") + config.responses_endpoint_suffix
        api_key = config.api_key or _responses_token_provider(config)

        client = AsyncOpenAI(api_key=api_key, base_url=base_url)

        _CLIENT_CACHE.responses = client
        logger.info("Azure Responses API client initialized with base_url: %s", base_url)
        return client

    except Exception as e:
        logger.error("Failed to initialize Azure Responses API client: %s", e)
        raise HTTPException(
            status_code=503, detail=f"Azure Responses API client initialization failed: {e!s}"
        ) from e


def reset_azure_client():
    """Reset the global Azure client instances (useful for testing)."""
    _CLIENT_CACHE.openai = None
    _CLIENT_CACHE.responses = None
    logger.info("Azure clients reset")
