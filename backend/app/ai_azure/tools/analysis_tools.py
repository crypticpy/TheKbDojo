"""
Azure Analysis Tools

Provides Azure-specific analysis tools for agents.
"""

import logging
import re
from typing import Any

from ...models.ai_models import Source, StructuredResearchOutput
from .bing_search import bing_search_tool

logger = logging.getLogger(__name__)


async def azure_analyze_logs(log_text: str) -> dict[str, Any]:
    """
    Analyze logs using Azure-specific patterns and insights.

    Args:
        log_text: Log text to analyze

    Returns:
        Analysis results with Azure-specific insights
    """
    logger.info("Azure log analysis tool invoked")

    # Azure-specific patterns to look for
    azure_patterns = {
        "authentication": r"(AADSTS\d+|Authentication failed|Token expired)",
        "resource_errors": r"(ResourceNotFound|ResourceGroupNotFound|SubscriptionNotFound)",
        "throttling": r"(RequestRateTooLarge|QuotaExceeded|TooManyRequests)",
        "deployment": r"(DeploymentFailed|ProvisioningState|InvalidTemplate)",
        "network": r"(NetworkSecurityGroup|VirtualNetwork|ConnectionTimeout)",
        "storage": r"(StorageAccount|BlobNotFound|ContainerNotFound)",
        "compute": r"(VirtualMachine|ScaleSet|AllocationFailed)",
    }

    findings: dict[str, Any] = {
        "total_lines": len(log_text.splitlines()),
        "errors": [],
        "warnings": [],
        "azure_specific": {},
        "recommendations": [],
    }

    # Standard error/warning detection
    error_pattern = re.compile(r"(ERROR|FAILED|EXCEPTION|CRITICAL)", re.IGNORECASE)
    warning_pattern = re.compile(r"(WARNING|WARN|CAUTION)", re.IGNORECASE)

    for line_num, line in enumerate(log_text.splitlines(), 1):
        if error_pattern.search(line):
            findings["errors"].append({"line": line_num, "snippet": line[:200]})
        elif warning_pattern.search(line):
            findings["warnings"].append({"line": line_num, "snippet": line[:200]})

    # Azure-specific pattern detection
    for category, pattern in azure_patterns.items():
        if matches := re.findall(pattern, log_text, re.IGNORECASE):
            findings["azure_specific"][category] = {
                "count": len(matches),
                "samples": list(set(matches[:5])),  # First 5 unique matches
            }

    # Generate Azure-specific recommendations
    if "authentication" in findings["azure_specific"]:
        findings["recommendations"].append(
            "Authentication issues detected. Check Azure AD configuration and token expiration."
        )

    if "throttling" in findings["azure_specific"]:
        findings["recommendations"].append(
            "Rate limiting detected. Consider implementing retry logic with exponential backoff."
        )

    if "deployment" in findings["azure_specific"]:
        findings["recommendations"].append(
            "Deployment failures found. Review ARM template validation and resource dependencies."
        )

    # Summary
    findings["summary"] = (
        f"Analyzed {findings['total_lines']} log lines. "
        f"Found {len(findings['errors'])} errors, {len(findings['warnings'])} warnings. "
        f"Detected {len(findings['azure_specific'])} Azure-specific issue categories."
    )

    return findings


async def azure_advanced_search(query: str) -> StructuredResearchOutput:
    """
    Perform advanced research using Azure AI and Bing Search.

    Args:
        query: Research query

    Returns:
        Structured research output with sources
    """
    logger.info("Azure advanced search invoked for: %s", query)

    try:
        # Perform Bing search
        search_results = await bing_search_tool(query, count=10)

        # Search Azure documentation specifically
        azure_results = await bing_search_tool(
            f"site:docs.microsoft.com OR site:learn.microsoft.com {query}", count=5
        )
    except (RuntimeError, ValueError, TypeError):
        logger.exception("Azure advanced search failed for query '%s'", query)
        return StructuredResearchOutput(
            content=(f"<p>Research for '{query}' encountered an error. Please try again.</p>"),
            sources=[],
        )

    # Combine results
    all_results = search_results + azure_results

    # Convert to Source objects
    sources = [
        Source(
            title=result.get("title", ""),
            url=result.get("url", ""),
            snippet=result.get("snippet") or "",
        )
        for result in all_results
    ]

    # Generate synthesized content
    content_parts = [
        f"<h2>Research Results for: {query}</h2>",
        f"<p>Found {len(sources)} relevant sources.</p>",
        "<h3>Key Findings:</h3>",
        "<ul>",
    ]

    # Add top findings
    for source in sources[:5]:
        snippet_text = (source.snippet or "").strip()
        if snippet_text:
            snippet_preview = snippet_text[:200]
            ellipsis = "..." if len(snippet_text) > 200 else ""
            content_parts.append(
                f"<li><strong>{source.title}</strong>: {snippet_preview}{ellipsis}</li>"
            )
        else:
            content_parts.append(f"<li><strong>{source.title}</strong></li>")

    content_parts.append("</ul>")

    # Add Azure-specific insights
    azure_sources = [
        src for src in sources if "microsoft.com" in src.url or "azure" in src.url.lower()
    ]
    if azure_sources:
        content_parts.extend(
            [
                "<h3>Azure Documentation:</h3>",
                (
                    f"<p>Found {len(azure_sources)} Azure-specific resources "
                    "that provide official guidance.</p>"
                ),
            ]
        )

    content = "\n".join(content_parts)

    return StructuredResearchOutput(content=content, sources=sources[:10])  # Return top 10 sources


async def azure_cost_analysis(
    resource_group: str, subscription_id: str, time_period: str = "LastMonth"
) -> dict[str, Any]:
    """
    Analyze Azure costs (simulated for now).

    Args:
        resource_group: Resource group name
        subscription_id: Subscription ID
        time_period: Time period for analysis

    Returns:
        Cost analysis results
    """
    logger.info("Azure cost analysis for RG: %s", resource_group)

    # This would integrate with Azure Cost Management API in production
    # For now, return simulated analysis

    return {
        "resource_group": resource_group,
        "subscription_id": subscription_id,
        "time_period": time_period,
        "total_cost": 1250.50,
        "currency": "USD",
        "top_services": [
            {"service": "Virtual Machines", "cost": 450.00, "percentage": 36},
            {"service": "Storage", "cost": 300.00, "percentage": 24},
            {"service": "Azure OpenAI", "cost": 250.00, "percentage": 20},
            {"service": "Networking", "cost": 150.00, "percentage": 12},
            {"service": "Other", "cost": 100.50, "percentage": 8},
        ],
        "recommendations": [
            "Consider using Reserved Instances for VMs to save up to 72%",
            "Review storage tiers - move infrequently accessed data to Cool tier",
            "Optimize Azure OpenAI token usage with caching strategies",
        ],
        "trend": "increasing",
        "forecast_next_month": 1350.00,
    }
