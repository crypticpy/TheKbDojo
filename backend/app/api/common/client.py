# backend/app/api/common/client.py
"""
OpenAI client initialization and dependencies.

This module manages the creation of the OpenAI client and provides a FastAPI
dependency for ensuring a client is available when needed by endpoints.
"""

import logging
import os

from dotenv import find_dotenv, load_dotenv
from fastapi import HTTPException
from openai import AsyncOpenAI, OpenAI, OpenAIError

# Ensure environment variables are loaded before client initialization
load_dotenv(find_dotenv())

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# --- OpenAI Client Initialization ---
# This module is the single place OpenAI clients are constructed.
OPENAI_CLIENT: OpenAI | None = None
ASYNC_OPENAI_CLIENT: AsyncOpenAI | None = None
if api_key := os.getenv("OPENAI_API_KEY"):
    try:
        OPENAI_CLIENT = OpenAI(api_key=api_key)
        ASYNC_OPENAI_CLIENT = AsyncOpenAI(api_key=api_key)
        logger.info("OpenAI clients initialized successfully.")
    except Exception as e:
        logger.exception("Failed to initialize OpenAI clients: %s", e)
        OPENAI_CLIENT = None
        ASYNC_OPENAI_CLIENT = None
else:
    logger.critical("OPENAI_API_KEY environment variable not set. AI endpoints will fail.")
    OPENAI_CLIENT = None
    ASYNC_OPENAI_CLIENT = None


# --- Client Dependency ---
def get_openai_client():
    """Dependency to check for OpenAI client availability.

    Returns:
        OpenAI: The initialized OpenAI client

    Raises:
        HTTPException: If the OpenAI client is not available
    """
    if OPENAI_CLIENT is None:
        raise HTTPException(
            status_code=503,
            detail="OpenAI client is not available. Check API key and configuration.",
        )
    return OPENAI_CLIENT


def get_async_openai_client() -> AsyncOpenAI:
    """Dependency/accessor for the asynchronous OpenAI client.

    Any ``async def`` code path must use this client so API calls do not
    block the event loop.

    Returns:
        AsyncOpenAI: The initialized asynchronous OpenAI client

    Raises:
        HTTPException: If the OpenAI client is not available
    """
    if ASYNC_OPENAI_CLIENT is None:
        raise HTTPException(
            status_code=503,
            detail="OpenAI client is not available. Check API key and configuration.",
        )
    return ASYNC_OPENAI_CLIENT


# --- Error Handling ---
def handle_openai_error(e: OpenAIError, endpoint_name: str):
    """Standardized error handling for OpenAI API errors.

    Args:
        e: The OpenAI error object
        endpoint_name: The name of the endpoint where the error occurred

    Raises:
        HTTPException: With appropriate status code and message
    """
    logger.error("OpenAI API error during %s: %s", endpoint_name, e)
    raise HTTPException(status_code=500, detail=f"OpenAI API error: {e}")
