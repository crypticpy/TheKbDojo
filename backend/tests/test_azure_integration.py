"""
Azure AI Integration Tests

Tests for Azure AI service integration and service switching.
"""

import os
from unittest.mock import Mock, patch

import pytest
from fastapi.testclient import TestClient

# Set Azure mode for testing
os.environ["USE_AZURE_AI"] = "true"
os.environ["AZURE_OPENAI_ENDPOINT"] = "https://test.openai.azure.com/"
os.environ["AZURE_OPENAI_API_KEY"] = "test-key"

from app.ai_azure.agents.registry import get_azure_agent, list_azure_agents
from app.ai_azure.config import get_azure_config
from app.models.ai_models import AgentContent
from app.services import get_ai_service, is_azure_mode, reset_service
from app.services.azure_service import AzureAIService


class TestAzureConfiguration:
    """Test Azure configuration management."""

    def test_azure_config_loading(self):
        """Test that Azure configuration loads correctly."""
        config = get_azure_config()

        assert config.endpoint == "https://test.openai.azure.com/"
        assert config.api_key == "test-key"
        assert config.api_version == "2024-05-01-preview"

    def test_deployment_mapping(self):
        """Test model to deployment name mapping."""
        from app.ai_azure.config import get_deployment_name

        config = get_azure_config()

        assert get_deployment_name("gpt-4o", config) == "gpt-4o"
        assert get_deployment_name("gpt-5", config) == "gpt-5"
        assert get_deployment_name("unknown-model", config) == "unknown-model"


class TestServiceFactory:
    """Test AI service factory pattern."""

    def setup_method(self):
        """Reset service before each test."""
        reset_service()

    def test_azure_mode_detection(self):
        """Test that Azure mode is correctly detected."""
        assert is_azure_mode()

    @patch.dict(os.environ, {"USE_AZURE_AI": "false"})
    def test_openai_mode_detection(self):
        """Test OpenAI mode detection."""
        reset_service()
        assert not is_azure_mode()

    def test_azure_service_creation(self):
        """Test that Azure service is created when configured."""
        service = get_ai_service()
        assert isinstance(service, AzureAIService)
        assert service.get_service_name() == "Azure AI"

    @patch.dict(os.environ, {"USE_AZURE_AI": "false", "OPENAI_API_KEY": "sk-test"})
    def test_openai_service_creation(self):
        """Test that OpenAI service is created when configured."""
        reset_service()
        from app.services.openai_service import OpenAIService

        service = get_ai_service()
        assert isinstance(service, OpenAIService)
        assert service.get_service_name() == "OpenAI"


class TestAzureAgents:
    """Test Azure agent implementations."""

    def test_agent_registration(self):
        """Test that Azure agents are properly registered."""
        agents = list_azure_agents()

        expected_agents = [
            "kb_it",
            "standard_research",
            "query_planner",
            "synthesizer",
            "root_cause",
            "issue_breakdown",
            "kb_dojo",
        ]

        for agent_name in expected_agents:
            assert agent_name in agents

    def test_agent_retrieval(self):
        """Test retrieving Azure agents."""
        agent = get_azure_agent("kb_it")

        assert agent is not None
        assert agent.config.name == "kb_it"
        assert agent.config.use_bing_grounding
        assert "bing_search" in agent.config.tools

    def test_agent_configuration(self):
        """Test Azure agent configurations."""
        research_agent = get_azure_agent("standard_research")

        assert research_agent is not None
        assert research_agent.config.model == "gpt-5"
        assert research_agent.config.use_bing_grounding

        planner_agent = get_azure_agent("query_planner")
        assert planner_agent is not None
        assert planner_agent.config.model == "gpt-4o"
        assert planner_agent.config.json_output


class TestAzureTools:
    """Test Azure-specific tools."""

    @pytest.mark.asyncio
    async def test_bing_search_unconfigured_returns_no_results(self, monkeypatch):
        """Unconfigured Bing must return zero results — never fabricated ones."""
        from app.ai_azure.tools import bing_search, bing_search_tool

        monkeypatch.delenv("AZURE_BING_SEARCH_KEY", raising=False)
        monkeypatch.setattr(bing_search, "_bing_tool", None)

        results = await bing_search_tool("Azure OpenAI", count=3)

        assert results == []

    @pytest.mark.asyncio
    async def test_azure_log_analysis(self):
        """Test Azure log analysis tool."""
        from app.ai_azure.tools import azure_analyze_logs

        sample_log = """
        ERROR: AADSTS50076: Authentication failed
        WARNING: RequestRateTooLarge - API throttling
        INFO: Deployment successful
        ERROR: ResourceGroupNotFound: rg-test
        """

        analysis = await azure_analyze_logs(sample_log)

        assert "errors" in analysis
        assert "warnings" in analysis
        assert "azure_specific" in analysis
        assert "authentication" in analysis["azure_specific"]
        assert "throttling" in analysis["azure_specific"]
        assert len(analysis["recommendations"]) > 0


class TestAPIRouting:
    """Test API routing with Azure service."""

    @pytest.fixture(autouse=True)
    def _client(self, app_in_mode):
        """Build the app with Azure routing pinned.

        The routing switch in ``app.api`` runs at import time, so a
        module-level ``from app.main import app`` captures whichever mode
        was ambient when the app package was first imported during test
        collection. Rebuilding via ``app_in_mode`` makes these tests
        independent of collection order.
        """
        self.client = TestClient(app_in_mode(use_azure=True))

    @patch("app.services.azure_service.AzureAIService.health_check")
    async def test_health_endpoint_azure(self, mock_health):
        """Test health check endpoint with Azure service."""
        mock_health.return_value = {"status": "healthy", "provider": "Azure AI", "configured": True}

        response = self.client.get("/api/ai/health")

        assert response.status_code == 200
        data = response.json()
        assert data["service"] == "Azure AI"
        assert data["status"] == "healthy"

    @patch("app.services.azure_service.AzureAIService.improve_text")
    async def test_improve_endpoint_azure(self, mock_improve):
        """Test text improvement with Azure service."""
        mock_improve.return_value = Mock(
            improved_text=AgentContent(
                content="Improved text from Azure",
                format="html",
            )
        )

        response = self.client.post(
            "/api/ai/improve", json={"selected_text": "Original text", "prompt": "Make it better"}
        )

        assert response.status_code == 200
        data = response.json()
        assert "improved_text" in data
        assert data["improved_text"]["content"] == "Improved text from Azure"
        assert data["improved_text"]["format"] == "html"

    @patch("app.services.azure_service.AzureAIService.research_topic")
    async def test_research_endpoint_azure(self, mock_research):
        """Test research endpoint with Azure service."""
        mock_research.return_value = ("Research content from Azure", [])

        response = self.client.post("/api/ai/research", json={"query": "Azure OpenAI pricing"})

        assert response.status_code == 200
        data = response.json()
        assert data["provider"] == "Azure AI"
        assert "content" in data


class TestAzureContext:
    """Test Azure context management."""

    def test_context_creation(self):
        """Test creating Azure context."""
        from app.ai_azure.context import AzureAIContext

        context = AzureAIContext(deployment_name="test-deployment", use_bing_grounding=True)

        assert context.deployment_name == "test-deployment"
        assert context.use_bing_grounding
        assert context.total_tokens == 0

    def test_token_tracking(self):
        """Test token usage tracking."""
        from app.ai_azure.context import AzureAIContext

        context = AzureAIContext()
        context.update_token_usage(prompt_tokens=100, completion_tokens=50)

        assert context.prompt_tokens == 100
        assert context.completion_tokens == 50
        assert context.total_tokens == 150
        assert context.estimated_cost > 0

    def test_source_collection(self):
        """Test source collection in context."""
        from app.ai_azure.context import AzureAIContext

        context = AzureAIContext()
        context.add_source(title="Test Source", url="https://example.com", snippet="Test snippet")

        assert len(context.sources) == 1
        assert context.sources[0]["title"] == "Test Source"


class TestServiceSwitching:
    """Test switching between OpenAI and Azure services."""

    def setup_method(self):
        """Reset service before each test."""
        reset_service()

    @patch.dict(os.environ, {"USE_AZURE_AI": "true"})
    def test_switch_to_azure(self):
        """Test switching to Azure service."""
        service = get_ai_service()
        assert service.get_service_name() == "Azure AI"

    @patch.dict(os.environ, {"USE_AZURE_AI": "false", "OPENAI_API_KEY": "sk-test"})
    def test_switch_to_openai(self):
        """Test switching to OpenAI service."""
        reset_service()
        service = get_ai_service()
        assert service.get_service_name() == "OpenAI"

    def test_service_caching(self):
        """Test that service is cached."""
        service1 = get_ai_service()
        service2 = get_ai_service()
        assert service1 is service2

    def test_force_reload(self):
        """Test force reloading service."""
        service1 = get_ai_service()
        service2 = get_ai_service(force_reload=True)
        assert service1 is not service2


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
