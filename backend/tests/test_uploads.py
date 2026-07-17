# backend/tests/test_uploads.py
"""Tests for hardened image uploads (WP-2.5).

Covers the acceptance criteria: oversize rejected with 413, wrong type
rejected with 415, content that lies about its type rejected with 415,
valid images accepted, disk writes off the event loop, retention sweep.
"""

import asyncio
import io
import os
import time

import pytest
from fastapi.testclient import TestClient

from app.api.uploads import images

PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
JPEG_BYTES = b"\xff\xd8\xff\xe0" + b"\x00" * 64
WEBP_BYTES = b"RIFF" + b"\x20\x00\x00\x00" + b"WEBP" + b"\x00" * 64


@pytest.fixture()
def client(app_in_mode, monkeypatch, tmp_path):
    monkeypatch.setattr(images, "UPLOAD_DIR", tmp_path)
    return TestClient(app_in_mode(use_azure=False))


def _upload(client, content: bytes, content_type: str, filename: str = "pic.png"):
    return client.post(
        "/api/ai/upload-image",
        files={"file": (filename, io.BytesIO(content), content_type)},
    )


class TestUploadValidation:
    def test_valid_png_accepted(self, client, tmp_path):
        response = _upload(client, PNG_BYTES, "image/png")

        assert response.status_code == 201
        url = response.json()["url"]
        assert url.startswith("/static/uploads/")
        saved = tmp_path / url.rsplit("/", 1)[1]
        assert saved.read_bytes() == PNG_BYTES

    def test_valid_webp_accepted(self, client):
        response = _upload(client, WEBP_BYTES, "image/webp", filename="pic.webp")
        assert response.status_code == 201

    def test_disallowed_content_type_rejected_415(self, client):
        response = _upload(client, b"<html></html>", "text/html", filename="page.html")
        assert response.status_code == 415

    def test_svg_rejected_415(self, client):
        response = _upload(client, b"<svg></svg>", "image/svg+xml", filename="pic.svg")
        assert response.status_code == 415

    def test_content_not_matching_declared_type_rejected_415(self, client, tmp_path):
        """An HTML payload dressed up as a PNG must fail the magic-byte check."""
        response = _upload(client, b"<script>alert(1)</script>", "image/png")

        assert response.status_code == 415
        assert not list(tmp_path.iterdir())  # nothing written

    def test_oversize_rejected_413_and_partial_removed(self, client, tmp_path, monkeypatch):
        monkeypatch.setattr(images, "MAX_UPLOAD_MB", 1)
        oversized = PNG_BYTES + os.urandom(2 * 1024 * 1024)

        response = _upload(client, oversized, "image/png")

        assert response.status_code == 413
        assert not list(tmp_path.iterdir())  # partial file unlinked

    def test_filename_is_sanitized(self, client):
        response = _upload(client, PNG_BYTES, "image/png", filename="../../evil name.png")

        assert response.status_code == 201
        url = response.json()["url"]
        assert "/../" not in url
        assert " " not in url


class TestEventLoopSafety:
    @pytest.mark.asyncio
    async def test_disk_writes_run_in_thread(self, tmp_path, monkeypatch):
        monkeypatch.setattr(images, "UPLOAD_DIR", tmp_path)
        thread_calls: list[str] = []
        real_to_thread = asyncio.to_thread

        async def spying_to_thread(func, *args, **kwargs):
            thread_calls.append(getattr(func, "__name__", repr(func)))
            return await real_to_thread(func, *args, **kwargs)

        monkeypatch.setattr(images.asyncio, "to_thread", spying_to_thread)

        class FakeUpload:
            """Upload whose first chunk was already consumed, matching the endpoint flow."""

            def __init__(self, remainder: bytes):
                self._stream = io.BytesIO(remainder)

            async def read(self, size: int) -> bytes:
                return self._stream.read(size)

        await images._save_stream(FakeUpload(b""), PNG_BYTES, tmp_path / "out.png")

        assert "open" in thread_calls
        assert "write" in thread_calls
        assert (tmp_path / "out.png").read_bytes() == PNG_BYTES


class TestRetentionSweep:
    @pytest.mark.asyncio
    async def test_sweep_removes_only_expired_files(self, tmp_path, monkeypatch):
        monkeypatch.setattr(images, "UPLOAD_DIR", tmp_path)
        old_file = tmp_path / "old.png"
        new_file = tmp_path / "new.png"
        old_file.write_bytes(PNG_BYTES)
        new_file.write_bytes(PNG_BYTES)
        expired = time.time() - 40 * 24 * 3600
        os.utime(old_file, (expired, expired))

        removed = await images.sweep_uploads(retention_days=30)

        assert removed == 1
        assert not old_file.exists()
        assert new_file.exists()
