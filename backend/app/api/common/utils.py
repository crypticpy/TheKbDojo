# backend/app/api/common/utils.py
"""
Utility functions for the KB Dojo API.

This module provides common functionality used across multiple endpoints,
particularly source parsing and other shared operations.
"""

import logging
import re

from pydantic import HttpUrl, ValidationError

from ...models.ai_models import Source

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


def _find_source_section(text: str) -> tuple[str, str, str | None]:
    """Find the sources section in the text.

    Args:
        text: The text to search for sources section.

    Returns:
        A tuple containing:
            - The summary text
            - The sources section text
            - The marker used, if any
    """
    # Special case handling for code block pattern followed by SOURCES:
    code_block_pattern = re.compile(r"^```\w*\n(.*?)\n```\s*\n+SOURCES:", re.DOTALL)
    code_block_match = code_block_pattern.search(text)

    # Try multiple source marker patterns
    source_markers = [
        "SOURCES:",
        "Sources:",
        "REFERENCES:",
        "References:",
        "CITATIONS:",
        "Citations:",
    ]
    marker_pos = -1
    marker_used = None

    for marker in source_markers:
        pos = text.find(marker)
        if pos >= 0 and (marker_pos < 0 or pos < marker_pos):
            marker_pos = pos
            marker_used = marker

    if code_block_match:
        # Found a code block pattern followed by SOURCES:
        logger.info("Found code block followed by SOURCES: pattern")
        summary = code_block_match[1]

        # Get the sources section
        sources_section = text[marker_pos:] if marker_pos >= 0 else ""
        return summary, sources_section, marker_used

    if marker_pos >= 0:
        logger.info("Found sources marker '%s' at position %d", marker_used, marker_pos)

        # Split content
        if marker_pos == 0:
            summary = ""
        else:
            # Check if marker is on its own line
            newline_before = text.rfind("\n", 0, marker_pos)
            summary = "" if newline_before < 0 else text[:newline_before].strip()

        sources_section = text[marker_pos:]
        return summary, sources_section, marker_used

    # Check for common patterns that might be sources without explicit markers
    # Look for a series of Markdown links at the end of the text
    link_section_pattern = re.compile(r"\n\n((?:\s*-\s*\[.*?\]\(.*?\)\s*\n?)+)$", re.DOTALL)

    if link_section_match := link_section_pattern.search(text):
        logger.info("Found unmarked source list at the end of the text")
        sources_section = link_section_match[1]
        summary = text[: link_section_match.start()].strip()
        return summary, sources_section, None

    # No SOURCES: marker or link pattern found
    logger.info("No source markers or patterns found in the text")
    return text, "", None


def _extract_source_links(sources_section: str) -> list[Source]:
    """Extract source links from the sources section.

    Args:
        sources_section: The text containing possible source links.

    Returns:
        A list of Source objects extracted from the text.
    """
    sources = []

    # Extract markdown links - support various formats
    # Standard format: - [Title](URL)
    link_pattern1 = re.compile(r"\s*-\s*\[(.*?)\]\((.*?)\)")
    # Numbered format: 1. [Title](URL)
    link_pattern2 = re.compile(r"\s*\d+\.\s*\[(.*?)\]\((.*?)\)")
    # HTML format: <a href="URL">Title</a>
    link_pattern3 = re.compile(r'<a\s+href=[\'"](.*?)[\'"][^>]*>(.*?)</a>')

    # Try all patterns
    link_matches = (
        link_pattern1.findall(sources_section)
        or link_pattern2.findall(sources_section)
        or link_pattern3.findall(sources_section)
    )

    # Reverse title and URL for HTML format if we matched HTML links
    if link_matches and link_matches == link_pattern3.findall(sources_section):
        link_matches = [(title, url) for url, title in link_matches]

    if link_matches:
        logger.info("Found %d potential links in sources section", len(link_matches))

        for title, url in link_matches:
            title = title.strip()
            url = url.strip()

            # Try to fix common URL issues
            if not (url.startswith("http://") or url.startswith("https://")):
                if url.startswith("www."):
                    url = f"https://{url}"
                else:
                    # Not a valid URL, skip
                    logger.warning("Invalid URL format '%s', skipping", url)
                    continue

            try:
                # Validate URL using Pydantic
                validated_url = HttpUrl(url)
                sources.append(Source(title=title or url, url=str(validated_url)))
                logger.debug("Added source: %s", title or url)
            except ValidationError as e:
                logger.warning("Invalid URL '%s' in source: %s", url, e)

        return sources

    # Last resort: try to extract any URLs from the sources section
    url_pattern = re.compile(r'https?://[^\s<>"\']+')
    if url_matches := url_pattern.findall(sources_section):
        logger.info("Found %d raw URLs in sources section", len(url_matches))
        for url in url_matches:
            try:
                # Validate URL using Pydantic
                validated_url = HttpUrl(url)
                sources.append(
                    Source(
                        title=url,  # Use URL as title if no title is available
                        url=str(validated_url),
                    )
                )
                logger.debug("Added source from raw URL: %s", url)
            except ValidationError as e:
                logger.warning("Invalid raw URL '%s': %s", url, e)
    else:
        logger.warning("No markdown links or URLs found in the sources section")

    return sources


def _clean_summary(summary: str) -> str:
    """Clean up the summary by removing code block markers.

    Args:
        summary: The raw summary text.

    Returns:
        Cleaned summary text.
    """
    if summary:
        # Strip code block markers
        summary = re.sub(r"```\w*\n?|\n?```", "", summary)
        summary = summary.strip()

    return summary


def _log_extracted_sources(summary: str, sources: list[Source]) -> None:
    """Log information about extracted sources.

    Args:
        summary: The extracted summary.
        sources: List of extracted sources.
    """
    if sources:
        logger.info("Successfully extracted %d sources:", len(sources))
        for i, source in enumerate(sources):
            logger.info("  Source %d: %s - %s", i + 1, source.title[:30], source.url)
    else:
        logger.warning("No sources were extracted from the text")

    logger.info(
        "Finished parsing. Summary length: %d, Source count: %d", len(summary), len(sources)
    )


def parse_sources_from_text(text: str) -> tuple[str, list[Source]]:
    """Parses a markdown list of sources after a 'SOURCES:' marker.

    Handles optional code block markers around the text and extracts valid
    markdown links following the 'SOURCES:' marker (case-insensitive).

    Args:
        text: The raw text output from the AI agent.

    Returns:
        A tuple containing:
            - The main content string (summary) with sources section removed.
            - A list of validated Source objects.
    """
    logger.info("Starting source parsing for text of length %d", len(text))

    # Initialize and clean input
    cleaned_text = text.strip()

    # Find the sources section and summary
    summary, sources_section, _ = _find_source_section(cleaned_text)

    # Parse source links if we have a sources section
    sources = _extract_source_links(sources_section) if sources_section else []

    # Clean up any code block markers in the summary
    summary = _clean_summary(summary)

    # Final validation - ensure non-empty summary if we have sources
    summary = "Research complete. See sources below." if not summary and sources else summary

    # Log our findings with detailed information
    _log_extracted_sources(summary, sources)

    return summary, sources
