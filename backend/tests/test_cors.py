# backend/tests/test_cors.py
"""Tests for fail-closed CORS origin resolution (WP-2.8)."""

import pytest

from app.cors import resolve_cors_origins


@pytest.fixture(autouse=True)
def clean_env(monkeypatch):
    for var in ("ENVIRONMENT", "FRONTEND_URL", "WEBSITE_HOSTNAME", "ADDITIONAL_ORIGINS", "HOST"):
        monkeypatch.delenv(var, raising=False)


class TestProduction:
    def test_no_configured_origins_resolves_empty_never_wildcard(self, caplog):
        origins = resolve_cors_origins("production")

        assert origins == []
        assert "*" not in origins
        assert any(record.levelname == "CRITICAL" for record in caplog.records)

    def test_frontend_url_and_wss_variant(self, monkeypatch):
        monkeypatch.setenv("FRONTEND_URL", "https://kbdojo.example.com")

        origins = resolve_cors_origins("production")

        assert origins == ["https://kbdojo.example.com", "wss://kbdojo.example.com"]

    def test_azure_hostname_allowed(self, monkeypatch):
        monkeypatch.setenv("WEBSITE_HOSTNAME", "kbdojo.azurewebsites.net")

        origins = resolve_cors_origins("production")

        assert "https://kbdojo.azurewebsites.net" in origins
        assert "wss://kbdojo.azurewebsites.net" in origins

    def test_additional_origins_split_and_stripped(self, monkeypatch):
        monkeypatch.setenv("ADDITIONAL_ORIGINS", "https://a.example.com, https://b.example.com ,")

        origins = resolve_cors_origins("production")

        assert origins == ["https://a.example.com", "https://b.example.com"]


class TestDevelopment:
    def test_localhost_origins_present(self):
        origins = resolve_cors_origins("development")

        assert "http://localhost:3000" in origins
        assert "ws://localhost:8000" in origins
        assert "*" not in origins

    def test_ambient_environment_defaults_to_development(self):
        assert "http://localhost:3000" in resolve_cors_origins()
