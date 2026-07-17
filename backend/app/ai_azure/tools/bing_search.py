"""
Bing Search Tool for Azure AI Agents

Provides web search grounding using Bing Search API.
"""

import logging
import os
from dataclasses import dataclass
from typing import Any

import httpx

logger = logging.getLogger(__name__)


@dataclass
class BingSearchResult:
    """Represents a single Bing search result."""

    title: str
    url: str
    snippet: str
    display_url: str | None = None
    date_published: str | None = None

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "title": self.title,
            "url": self.url,
            "snippet": self.snippet,
            "display_url": self.display_url,
            "date_published": self.date_published,
        }


class BingSearchTool:
    """
    Bing Search tool for Azure AI agents.

    This tool provides web search capabilities for grounding
    agent responses with current information.
    """

    def __init__(self, api_key: str | None = None):
        """
        Initialize Bing Search tool.

        Args:
            api_key: Bing Search API key (will use env var if not provided)
        """
        self.api_key = api_key or os.getenv("AZURE_BING_SEARCH_KEY")
        self.endpoint = os.getenv("AZURE_BING_SEARCH_ENDPOINT", "https://api.bing.microsoft.com/")
        self.search_url = f"{self.endpoint.rstrip('/')}/v7.0/search"

        if not self.api_key:
            logger.warning("Bing Search API key not configured. Search is unavailable.")

    @property
    def is_configured(self) -> bool:
        """Whether the tool has an API key and can perform real searches."""
        return bool(self.api_key)

    async def search(
        self,
        query: str,
        count: int = 10,
        offset: int = 0,
        mkt: str = "en-US",
        safe_search: str = "Moderate",
    ) -> list[BingSearchResult]:
        """
        Perform a Bing web search.

        Args:
            query: Search query
            count: Number of results to return
            offset: Offset for pagination
            mkt: Market/locale
            safe_search: Safe search setting

        Returns:
            List of search results — empty when the key is unset or the search
            fails. Results are never fabricated.
        """

        if not self.api_key:
            return []

        try:
            headers = {"Ocp-Apim-Subscription-Key": self.api_key, "Accept": "application/json"}

            params = {
                "q": query,
                "count": count,
                "offset": offset,
                "mkt": mkt,
                "safeSearch": safe_search,
                "textDecorations": True,
                "textFormat": "HTML",
            }

            async with httpx.AsyncClient() as client:
                response = await client.get(
                    self.search_url, headers=headers, params=params, timeout=10.0
                )
                response.raise_for_status()

                data = response.json()
                return self._parse_results(data)

        except httpx.HTTPError as e:
            logger.error(f"Bing Search API error: {e}")
            return []
        except Exception as e:
            logger.error(f"Unexpected error in Bing search: {e}")
            return []

    def _parse_results(self, data: dict[str, Any]) -> list[BingSearchResult]:
        """
        Parse Bing Search API response.

        Args:
            data: API response data

        Returns:
            List of parsed results
        """
        results = []

        web_pages = data.get("webPages", {})
        for item in web_pages.get("value", []):
            result = BingSearchResult(
                title=item.get("name", ""),
                url=item.get("url", ""),
                snippet=item.get("snippet", ""),
                display_url=item.get("displayUrl"),
                date_published=item.get("dateLastCrawled"),
            )
            results.append(result)

        return results

    async def search_news(
        self, query: str, count: int = 10, freshness: str = "Day"
    ) -> list[BingSearchResult]:
        """
        Search for news articles.

        Args:
            query: Search query
            count: Number of results
            freshness: Time range (Day, Week, Month)

        Returns:
            List of news results — empty when the key is unset or the search fails.
        """
        if not self.api_key:
            return []

        # Use news-specific endpoint
        news_url = f"{self.endpoint.rstrip('/')}/v7.0/news/search"

        try:
            headers = {"Ocp-Apim-Subscription-Key": self.api_key, "Accept": "application/json"}

            params = {"q": query, "count": count, "freshness": freshness, "mkt": "en-US"}

            async with httpx.AsyncClient() as client:
                response = await client.get(news_url, headers=headers, params=params, timeout=10.0)
                response.raise_for_status()

                data = response.json()
                return self._parse_news_results(data)

        except Exception as e:
            logger.error(f"Bing News Search error: {e}")
            return []

    def _parse_news_results(self, data: dict[str, Any]) -> list[BingSearchResult]:
        """Parse news search results."""
        results = []

        for item in data.get("value", []):
            result = BingSearchResult(
                title=item.get("name", ""),
                url=item.get("url", ""),
                snippet=item.get("description", ""),
                display_url=item.get("provider", [{}])[0].get("name", ""),
                date_published=item.get("datePublished"),
            )
            results.append(result)

        return results


# Global instance
_bing_tool: BingSearchTool | None = None


def get_bing_search_tool() -> BingSearchTool:
    """
    Get or create Bing Search tool instance.

    Returns:
        BingSearchTool: Configured tool instance
    """
    global _bing_tool
    if not _bing_tool:
        _bing_tool = BingSearchTool()
    return _bing_tool


async def bing_search_tool(
    query: str, count: int = 5, search_type: str = "web"
) -> list[dict[str, Any]]:
    """
    Function tool for Bing Search that can be used by Azure agents.

    Args:
        query: Search query
        count: Number of results
        search_type: Type of search (web, news)

    Returns:
        List of search results as dictionaries
    """
    tool = get_bing_search_tool()

    if search_type == "news":
        results = await tool.search_news(query, count)
    else:
        results = await tool.search(query, count)

    return [r.to_dict() for r in results]
