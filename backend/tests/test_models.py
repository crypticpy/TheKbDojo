"""Tests for Pydantic models and data validation."""

import sys
from pathlib import Path

# Add the backend directory to the Python path
sys.path.insert(0, str(Path(__file__).parent.parent))

import pytest
from pydantic import ValidationError

from app.models.ai_models import (
    AgentContent,
    DualImproveResponse,
    HealthResponse,
    ImprovementVersion,
    ResearchJobStatus,
    Source,
)


class TestModels:
    """Test suite for Pydantic models."""

    def test_improvement_version_valid(self):
        """Test creating a valid ImprovementVersion."""
        version = ImprovementVersion(
            version_id="v1",
            description="Concise version",
            improved_text=AgentContent(content="Improved content", format="html"),
        )
        assert version.version_id == "v1"
        assert version.improved_text.content == "Improved content"
        assert version.description == "Concise version"

    def test_improvement_version_missing_required_field(self):
        """Test that missing required fields raise ValidationError."""
        with pytest.raises(ValidationError):
            ImprovementVersion(
                version_id="v1",
                # Missing improved_text field
                description="Concise version",
            )

    def test_dual_improvement_response_validation(self):
        """Test DualImproveResponse with valid data."""
        response = DualImproveResponse(
            original_text="Original",
            versions=[
                ImprovementVersion(
                    version_id="v1",
                    description="Concise version",
                    improved_text=AgentContent(content="Improved", format="html"),
                )
            ],
        )
        assert response.original_text == "Original"
        assert len(response.versions) == 1

    def test_research_job_status_enum(self):
        """Test ResearchJobStatus enum values."""
        assert ResearchJobStatus.QUEUED.value == "queued"
        assert ResearchJobStatus.PLANNING.value == "planning"
        assert ResearchJobStatus.SEARCHING.value == "searching"
        assert ResearchJobStatus.SYNTHESIZING.value == "synthesizing"
        assert ResearchJobStatus.COMPLETED.value == "completed"
        assert ResearchJobStatus.FAILED.value == "failed"

    def test_health_response(self):
        """Test HealthResponse model."""
        health = HealthResponse(status="healthy")
        assert health.status == "healthy"

    def test_source_model(self):
        """Test Source model with all fields."""
        source = Source(title="Test Article", url="https://example.com")
        assert source.title == "Test Article"
        assert source.url == "https://example.com"
