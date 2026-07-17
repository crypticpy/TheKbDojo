# backend/app/connectors/router.py
"""HTTP surface for connectors (mounted at ``/api/connectors``).

- ``GET  /api/connectors`` — registry descriptors (drives the picker UX)
- ``POST /api/connectors/{name}/fetch`` — fetch one record as a
  ContextDocument plus its flattened ``context_text``
- ``POST /api/connectors/{name}/search`` — paginated search for the
  source picker
- ``POST /api/connectors/{name}/write`` — publish a generated KB draft
  as a new (or existing, if already published) article
- ``GET  /api/connectors/{name}/health`` — upstream reachability

Every fetch/search/write is audit-logged with the connector name and
outcome. Search queries and write titles/bodies are never logged
verbatim — they may contain sensitive incident details — only their
length and the result count/outcome are.
"""

import logging

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from .base import (
    ConnectorError,
    ConnectorNotFoundError,
    ConnectorSecurityError,
    ContextConnector,
    ContextDocument,
    KBDraft,
    SearchPage,
    WriteResult,
)
from .config import get_connectors_settings
from .registry import available_connectors, connector_dependency, get_connector

logger = logging.getLogger(__name__)

router = APIRouter()


class ConnectorDescriptor(BaseModel):
    """What a client needs to render a source picker entry."""

    name: str
    title: str
    kinds: tuple[str, ...]
    capabilities: list[str]
    configured: bool
    write_target: str | None = Field(
        default=None, description="Hostname shown in the publish confirmation, when writable."
    )


class FetchRequest(BaseModel):
    external_id: str = Field(..., min_length=1, max_length=200)
    kind: str = Field(default="incident", min_length=1, max_length=50)


class FetchResponse(BaseModel):
    document: ContextDocument
    context_text: str = Field(
        ..., description="Delimited, length-capped flattening for AI context fields."
    )


class SearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=500)
    kind: str = Field(default="incident", min_length=1, max_length=50)
    limit: int = Field(default=10, ge=1, le=50)
    cursor: str | None = Field(default=None, max_length=100)


class WriteRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=300)
    body_html: str = Field(..., min_length=1, max_length=200_000)
    correlation_id: str = Field(..., pattern=r"^[A-Za-z0-9-]{8,64}$")


@router.get("", response_model=list[ConnectorDescriptor])
async def list_connectors() -> list[ConnectorDescriptor]:
    """Registered connectors and their configuration state."""
    if not get_connectors_settings().enabled:
        return []
    descriptors = []
    for cls in available_connectors().values():
        instance = get_connector(cls.name)
        descriptors.append(
            ConnectorDescriptor(
                name=cls.name,
                title=cls.title,
                kinds=cls.kinds,
                capabilities=instance.effective_capabilities(),
                configured=instance.is_configured(),
                write_target=instance.write_target(),
            )
        )
    return descriptors


@router.post("/{name}/fetch", response_model=FetchResponse)
async def fetch_document(
    payload: FetchRequest,
    connector: ContextConnector = Depends(connector_dependency),
) -> FetchResponse:
    """Fetch one external record through a connector."""
    try:
        document = await connector.fetch(payload.external_id, payload.kind)
    except ConnectorNotFoundError as e:
        logger.info(
            "connector_fetch connector=%s kind=%s external_id=%s outcome=not_found",
            connector.name,
            payload.kind,
            payload.external_id,
        )
        raise HTTPException(status_code=404, detail=str(e)) from e
    except ConnectorSecurityError as e:
        logger.warning(
            "connector_fetch connector=%s external_id=%s outcome=refused reason=%s",
            connector.name,
            payload.external_id,
            e,
        )
        raise HTTPException(status_code=503, detail=str(e)) from e
    except ConnectorError as e:
        logger.error(
            "connector_fetch connector=%s external_id=%s outcome=upstream_error reason=%s",
            connector.name,
            payload.external_id,
            e,
        )
        raise HTTPException(status_code=502, detail=f"Upstream fetch failed: {e}") from e
    logger.info(
        "connector_fetch connector=%s kind=%s external_id=%s outcome=ok notes=%d",
        connector.name,
        payload.kind,
        payload.external_id,
        len(document.notes),
    )
    max_chars = get_connectors_settings().context_max_chars
    return FetchResponse(document=document, context_text=document.to_context_text(max_chars))


@router.post("/{name}/search", response_model=SearchPage)
async def search_connector(
    payload: SearchRequest,
    connector: ContextConnector = Depends(connector_dependency),
) -> SearchPage:
    """Search a connector for records to add as context (picker UX)."""
    try:
        page = await connector.search(
            payload.query, payload.kind, limit=payload.limit, cursor=payload.cursor
        )
    except ConnectorNotFoundError as e:
        logger.info(
            "connector_search connector=%s kind=%s query_len=%d outcome=not_found",
            connector.name,
            payload.kind,
            len(payload.query),
        )
        raise HTTPException(status_code=404, detail=str(e)) from e
    except ConnectorSecurityError as e:
        logger.warning(
            "connector_search connector=%s kind=%s query_len=%d outcome=refused reason=%s",
            connector.name,
            payload.kind,
            len(payload.query),
            e,
        )
        raise HTTPException(status_code=503, detail=str(e)) from e
    except ConnectorError as e:
        logger.error(
            "connector_search connector=%s kind=%s query_len=%d outcome=upstream_error reason=%s",
            connector.name,
            payload.kind,
            len(payload.query),
            e,
        )
        raise HTTPException(status_code=502, detail=f"Upstream search failed: {e}") from e
    logger.info(
        "connector_search connector=%s kind=%s query_len=%d outcome=ok results=%d",
        connector.name,
        payload.kind,
        len(payload.query),
        len(page.items),
    )
    return page


@router.post("/{name}/write", response_model=WriteResult)
async def write_document(
    payload: WriteRequest,
    connector: ContextConnector = Depends(connector_dependency),
) -> WriteResult:
    """Publish a generated KB draft through a connector."""
    if "write_kb" not in connector.effective_capabilities():
        raise HTTPException(
            status_code=403,
            detail=f"Write-back is not enabled for connector '{connector.name}'.",
        )
    draft = KBDraft(
        title=payload.title, body_html=payload.body_html, correlation_id=payload.correlation_id
    )
    try:
        result = await connector.write_back(draft)
    except ConnectorNotFoundError as e:
        logger.info(
            "connector_write connector=%s correlation_id=%s outcome=not_found",
            connector.name,
            payload.correlation_id,
        )
        raise HTTPException(status_code=404, detail=str(e)) from e
    except ConnectorSecurityError as e:
        logger.warning(
            "connector_write connector=%s correlation_id=%s outcome=refused reason=%s",
            connector.name,
            payload.correlation_id,
            e,
        )
        raise HTTPException(status_code=503, detail=str(e)) from e
    except ConnectorError as e:
        logger.error(
            "connector_write connector=%s correlation_id=%s outcome=upstream_error "
            "reason=%s title_len=%d",
            connector.name,
            payload.correlation_id,
            e,
            len(payload.title),
        )
        raise HTTPException(status_code=502, detail=f"Upstream write failed: {e}") from e
    logger.info(
        "connector_write connector=%s correlation_id=%s outcome=ok created=%s "
        "external_id=%s title_len=%d",
        connector.name,
        payload.correlation_id,
        result.created,
        result.external_id,
        len(payload.title),
    )
    return result


@router.get("/{name}/health")
async def connector_health(
    connector: ContextConnector = Depends(connector_dependency),
) -> dict[str, object]:
    """Upstream reachability for one connector."""
    result = await connector.health_check()
    return {"connector": connector.name, **result}
