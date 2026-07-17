"""
Azure AI Tools

Provides Azure-specific tools for agents including Bing Search grounding.
"""

from .analysis_tools import azure_advanced_search, azure_analyze_logs
from .bing_search import BingSearchResult, bing_search_tool

__all__ = [
    "bing_search_tool",
    "BingSearchResult",
    "azure_analyze_logs",
    "azure_advanced_search",
]
