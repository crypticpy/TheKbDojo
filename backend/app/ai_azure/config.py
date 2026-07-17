"""
Azure AI Configuration Management

Handles all Azure-specific configuration including endpoints,
authentication, and deployment mappings.
"""

import logging
import os
from dataclasses import dataclass

logger = logging.getLogger(__name__)


@dataclass
class AzureConfig:
    """Configuration for Azure AI services."""

    # Azure OpenAI Configuration
    endpoint: str
    api_version: str = "2024-05-01-preview"  # Default API version expected by tests
    api_key: str | None = None

    # Responses API Configuration
    use_responses_api: bool = True
    responses_endpoint_suffix: str = "/openai/v1/"

    # Azure AD Authentication
    use_managed_identity: bool = False
    tenant_id: str | None = None
    client_id: str | None = None
    client_secret: str | None = None

    # Model Deployments
    deployment_gpt4o: str = "gpt-4o"
    deployment_gpt5: str = "gpt-5"
    deployment_gpt5_mini: str = "gpt-5-mini"

    # Additional Services
    bing_search_key: str | None = None
    bing_search_endpoint: str = "https://api.bing.microsoft.com/"

    # Configuration
    deployment_prefix: str = "kbdojo"
    use_prompt_flow: bool = False
    enable_content_filter: bool = True


def get_azure_config() -> AzureConfig:
    """
    Load Azure configuration from environment variables.

    Returns:
        AzureConfig: Configuration object with Azure settings

    Raises:
        ValueError: If required configuration is missing
    """

    endpoint = os.getenv("AZURE_OPENAI_ENDPOINT")
    if not endpoint:
        raise ValueError("AZURE_OPENAI_ENDPOINT environment variable is required")

    # Build configuration from environment
    config = AzureConfig(
        endpoint=endpoint,
        api_version=os.getenv("AZURE_OPENAI_API_VERSION", "2024-05-01-preview"),
        api_key=os.getenv("AZURE_OPENAI_API_KEY"),
        # Responses API settings
        use_responses_api=os.getenv("AZURE_USE_RESPONSES_API", "true").lower() == "true",
        responses_endpoint_suffix=os.getenv("AZURE_RESPONSES_ENDPOINT_SUFFIX", "/openai/v1/"),
        # Authentication
        use_managed_identity=os.getenv("AZURE_USE_MANAGED_IDENTITY", "false").lower() == "true",
        tenant_id=os.getenv("AZURE_AD_TENANT_ID"),
        client_id=os.getenv("AZURE_AD_CLIENT_ID"),
        client_secret=os.getenv("AZURE_AD_CLIENT_SECRET"),
        # Deployments
        deployment_gpt4o=os.getenv("AZURE_DEPLOYMENT_GPT4O", "gpt-4o"),
        deployment_gpt5=os.getenv("AZURE_DEPLOYMENT_GPT5", "gpt-5"),
        deployment_gpt5_mini=os.getenv("AZURE_DEPLOYMENT_GPT5_MINI", "gpt-5-mini"),
        # Additional services
        bing_search_key=os.getenv("AZURE_BING_SEARCH_KEY"),
        bing_search_endpoint=os.getenv(
            "AZURE_BING_SEARCH_ENDPOINT", "https://api.bing.microsoft.com/"
        ),
        # Options
        deployment_prefix=os.getenv("AZURE_OPENAI_DEPLOYMENT_PREFIX", "kbdojo"),
        use_prompt_flow=os.getenv("AZURE_USE_PROMPT_FLOW", "false").lower() == "true",
        enable_content_filter=os.getenv("AZURE_ENABLE_CONTENT_FILTER", "true").lower() == "true",
    )

    # Validate authentication method
    if not config.use_managed_identity:
        if config.client_id and not config.client_secret:
            raise ValueError("AZURE_AD_CLIENT_SECRET required when using service principal")
        if not config.api_key and not config.client_id:
            raise ValueError("Either AZURE_OPENAI_API_KEY or Azure AD credentials required")

    logger.info(f"Azure configuration loaded for endpoint: {config.endpoint}")
    return config


def get_deployment_name(model: str, config: AzureConfig | None = None) -> str:
    """
    Map OpenAI model names to Azure deployment names using exact env/config values.
    - No prefixing or normalization.
    - Unknown models return the model string unchanged.
    """
    if config is None:
        dep_gpt4o = os.getenv("AZURE_DEPLOYMENT_GPT4O", "gpt-4o")
        dep_gpt5 = os.getenv("AZURE_DEPLOYMENT_GPT5", "gpt-5")
        dep_gpt5_mini = os.getenv("AZURE_DEPLOYMENT_GPT5_MINI", "gpt-5-mini")
    else:
        dep_gpt4o = config.deployment_gpt4o or "gpt-4o"
        dep_gpt5 = config.deployment_gpt5 or "gpt-5"
        dep_gpt5_mini = config.deployment_gpt5_mini or "gpt-5-mini"

    deployment = {
        "gpt-4o": dep_gpt4o,
        "gpt-5": dep_gpt5,
        "gpt-5-mini": dep_gpt5_mini,
        "o3-mini": dep_gpt5_mini,
    }.get(model, model)

    return deployment


def is_reasoning_model(model: str) -> bool:
    """
    Check if a model is a reasoning model (GPT-5 series) that doesn't support temperature.

    Args:
        model: Model name or deployment name

    Returns:
        bool: True if model is a reasoning model
    """
    reasoning_models = ["gpt-5", "o3-mini", "o1", "o1-mini"]
    model_lower = model.lower()
    return any(rm in model_lower for rm in reasoning_models)
