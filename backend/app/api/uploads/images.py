# backend/app/api/uploads/images.py
"""Image upload endpoints, hardened for pilot use.

Uploads are size-capped (``MAX_UPLOAD_MB``, default 10), restricted to an
allowlist of raster image types verified by **magic bytes** (SVG is
deliberately excluded — it can carry scripts and would need sanitizing),
written to disk off the event loop, and swept after
``UPLOAD_RETENTION_DAYS`` (default 30).

Files land in the local ``uploads/`` directory and are served from
``/static/uploads/``. That is a single-instance arrangement: the real fix
for production is object storage (Azure Blob) with lifecycle rules, which
Stage 6 of the pilot-readiness plan tracks.
"""

import asyncio
import logging
import os
import pathlib
import re
import time
import uuid
from typing import Any

from fastapi import APIRouter, File, HTTPException, UploadFile

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Initialize router
router = APIRouter()

# Used as default for image upload endpoint to avoid runtime function call in signature (flake8 B008)
DEFAULT_FILE_UPLOAD = File(...)

# Define upload directory relative to backend root
UPLOAD_DIR = pathlib.Path("./uploads")
# Create directory if it doesn't exist
UPLOAD_DIR.mkdir(exist_ok=True)

MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "10"))
UPLOAD_RETENTION_DAYS = int(os.getenv("UPLOAD_RETENTION_DAYS", "30"))
SWEEP_INTERVAL_S = 24 * 3600
CHUNK_SIZE = 64 * 1024

# Raster images only. SVG (image/svg+xml) is excluded on purpose: it is an
# XML document that can embed scripts, so serving user-supplied SVG without
# sanitization is an XSS vector.
_MAGIC_BYTES: dict[str, tuple[bytes, ...]] = {
    "image/png": (b"\x89PNG\r\n\x1a\n",),
    "image/jpeg": (b"\xff\xd8\xff",),
    "image/gif": (b"GIF87a", b"GIF89a"),
    "image/webp": (b"RIFF",),  # plus 'WEBP' at offset 8, checked below
}
ALLOWED_CONTENT_TYPES = frozenset(_MAGIC_BYTES)

# Strong references to sweeper tasks (asyncio only keeps weak ones)
_tasks: set[asyncio.Task[Any]] = set()


def _matches_magic(header: bytes, content_type: str) -> bool:
    """True if the file's leading bytes match its declared content type."""
    if not any(header.startswith(magic) for magic in _MAGIC_BYTES[content_type]):
        return False
    if content_type == "image/webp":
        return header[8:12] == b"WEBP"
    return True


@router.post("/upload-image", status_code=201)
async def upload_image(file: UploadFile = DEFAULT_FILE_UPLOAD):
    """Validate and save one image; returns its serving URL."""
    logger.info("Received image upload request for file: %s", file.filename)

    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=415,
            detail=("Unsupported image type. Allowed: " + ", ".join(sorted(ALLOWED_CONTENT_TYPES))),
        )

    try:
        first_chunk = await file.read(CHUNK_SIZE)
        if not _matches_magic(first_chunk, content_type):
            raise HTTPException(
                status_code=415,
                detail="File content does not match its declared image type.",
            )

        # Basic sanitization (replace spaces, limit length)
        safe_filename = re.sub(r"[^\w\.\-]", "_", file.filename or "uploaded_image")
        safe_filename = safe_filename[:100]

        # Add a unique prefix to avoid collisions (simple timestamp + uuid)
        unique_prefix = f"{int(time.time())}_{uuid.uuid4().hex[:6]}"
        destination_filename = f"{unique_prefix}_{safe_filename}"
        destination_path = UPLOAD_DIR / destination_filename

        await _save_stream(file, first_chunk, destination_path)

        # Construct the URL path (main.py serves ./uploads at /static/uploads/)
        file_url = f"/static/uploads/{destination_filename}"
        logger.info("Image saved successfully to %s. URL: %s", destination_path, file_url)
        return {"url": file_url}

    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Failed to upload image %s: %s", file.filename, e)
        raise HTTPException(status_code=500, detail=f"Failed to save uploaded file: {e!s}") from e
    finally:
        # Ensure the file pointer is closed
        await file.close()


async def _save_stream(
    file: UploadFile, first_chunk: bytes, destination_path: pathlib.Path
) -> None:
    """Stream the upload to disk, counting bytes against the size cap.

    Disk I/O runs via ``asyncio.to_thread`` so a slow disk never stalls
    the event loop. On rejection or failure the partial file is removed.
    """
    max_bytes = MAX_UPLOAD_MB * 1024 * 1024
    written = 0
    handle = await asyncio.to_thread(destination_path.open, "wb")
    try:
        chunk = first_chunk
        while chunk:
            written += len(chunk)
            if written > max_bytes:
                raise HTTPException(
                    status_code=413,
                    detail=f"Image exceeds the {MAX_UPLOAD_MB} MB upload limit.",
                )
            await asyncio.to_thread(handle.write, chunk)
            chunk = await file.read(CHUNK_SIZE)
    except BaseException:
        await asyncio.to_thread(handle.close)
        await asyncio.to_thread(destination_path.unlink, True)  # missing_ok
        raise
    else:
        await asyncio.to_thread(handle.close)


async def sweep_uploads(retention_days: int | None = None) -> int:
    """Delete uploaded files older than the retention window; returns count."""
    days = UPLOAD_RETENTION_DAYS if retention_days is None else retention_days
    cutoff = time.time() - days * 24 * 3600

    def _sweep() -> int:
        removed = 0
        for path in UPLOAD_DIR.iterdir():
            if path.is_file() and path.stat().st_mtime < cutoff:
                path.unlink(missing_ok=True)
                removed += 1
        return removed

    removed = await asyncio.to_thread(_sweep)
    if removed:
        logger.info("Upload retention sweep removed %d file(s) older than %d days", removed, days)
    return removed


def start_retention_sweeper(interval_s: int = SWEEP_INTERVAL_S) -> asyncio.Task[Any]:
    """Start the periodic upload retention sweep (call once on app startup)."""

    async def _sweeper_loop() -> None:
        while True:
            try:
                await sweep_uploads()
            except Exception:  # the sweeper must never die
                logger.exception("Upload retention sweep failed")
            await asyncio.sleep(interval_s)

    task = asyncio.create_task(_sweeper_loop())
    _tasks.add(task)
    task.add_done_callback(_tasks.discard)
    return task
