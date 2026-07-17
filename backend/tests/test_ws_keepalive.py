# backend/tests/test_ws_keepalive.py
"""Tests for the shared WebSocket keepalive loop (WP-2.4)."""

import asyncio

import pytest
from fastapi import WebSocketDisconnect

from app.api.common import ws
from app.api.common.job_registry import InMemoryJobStore, JobRegistry
from app.api.common.ws import websocket_keepalive_loop

TIMEOUT = object()  # sentinel: this receive never returns (client is quiet)


class FakeSocket:
    """Scripted socket: each receive_text() consumes one script entry."""

    def __init__(self, script, *, send_fails=False):
        self.script = list(script)
        self.send_fails = send_fails
        self.sent_json: list[dict] = []
        self.sent_text: list[str] = []

    async def receive_text(self) -> str:
        if not self.script:
            raise WebSocketDisconnect(code=1000)
        item = self.script.pop(0)
        if item is TIMEOUT:
            await asyncio.sleep(999)  # let the loop's receive timeout fire
        if isinstance(item, Exception):
            raise item
        assert isinstance(item, str)
        return item

    async def send_json(self, data: dict) -> None:
        if self.send_fails:
            raise OSError("half-open socket")
        self.sent_json.append(data)

    async def send_text(self, text: str) -> None:
        self.sent_text.append(text)


@pytest.fixture()
def reg():
    return JobRegistry(InMemoryJobStore(), success_ttl_s=3600, failure_ttl_s=3600)


@pytest.fixture(autouse=True)
def fast_receive_timeout(monkeypatch):
    monkeypatch.setattr(ws, "RECEIVE_TIMEOUT_S", 0.01)


@pytest.mark.asyncio
async def test_quiet_but_healthy_client_survives(reg):
    """8 silent receive-timeouts ≈ 6 simulated minutes; successful pings keep it alive."""
    socket = FakeSocket([TIMEOUT] * 8)
    reg.create("job-1", "research", status="searching")
    reg.attach("job-1", socket)

    await asyncio.wait_for(websocket_keepalive_loop(socket, "job-1", job_registry=reg), timeout=5)

    pings = [m for m in socket.sent_json if m.get("type") == "ping"]
    assert len(pings) == 8  # every quiet interval was probed, none tripped the cap
    assert pings[0]["status"] == "searching"
    assert reg.sockets("job-1") == ()  # detached on clean disconnect


@pytest.mark.asyncio
async def test_half_open_socket_detaches_after_cap(reg):
    socket = FakeSocket([TIMEOUT] * 10, send_fails=True)
    reg.attach("job-1", socket)

    await asyncio.wait_for(websocket_keepalive_loop(socket, "job-1", job_registry=reg), timeout=5)

    assert socket.script  # loop gave up at the failure cap, not at script end
    assert reg.sockets("job-1") == ()


@pytest.mark.asyncio
async def test_answers_both_client_ping_formats(reg):
    socket = FakeSocket(["ping", '{"type": "ping"}'])
    reg.attach("job-1", socket)

    await asyncio.wait_for(websocket_keepalive_loop(socket, "job-1", job_registry=reg), timeout=5)

    assert socket.sent_text == ["pong"]
    assert [m for m in socket.sent_json if m.get("type") == "pong"]


class FlakyPingSocket(FakeSocket):
    """Server pings fail transiently; everything else behaves normally."""

    def __init__(self, script, *, failing_pings: int):
        super().__init__(script)
        self.failing_pings = failing_pings

    async def send_json(self, data: dict) -> None:
        if data.get("type") == "ping" and self.failing_pings > 0:
            self.failing_pings -= 1
            raise OSError("transient")
        await super().send_json(data)


@pytest.mark.asyncio
async def test_failure_counter_resets_on_client_message(reg, monkeypatch):
    """Two failed pings, then client activity, then two more failures: no disconnect at 3."""
    monkeypatch.setattr(ws, "MAX_PING_FAILURES", 3)
    socket = FlakyPingSocket([TIMEOUT, TIMEOUT, "hello", TIMEOUT, TIMEOUT], failing_pings=4)
    reg.attach("job-1", socket)

    await asyncio.wait_for(websocket_keepalive_loop(socket, "job-1", job_registry=reg), timeout=5)

    assert not socket.script  # survived to the scripted disconnect — never hit the cap
    assert reg.sockets("job-1") == ()
