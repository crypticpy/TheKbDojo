import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import { connectToJob } from "../jobWebSocket";

class FakeWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  static instances: FakeWebSocket[] = [];

  readyState = FakeWebSocket.CONNECTING;
  onopen: (() => void) | null = null;
  onmessage: ((event: unknown) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  onclose: ((event: unknown) => void) | null = null;

  constructor(public url: string) {
    FakeWebSocket.instances.push(this);
  }

  send(_data: string) {}

  close(_code?: number, _reason?: string) {
    this.readyState = FakeWebSocket.CLOSED;
  }
}

describe("jobWebSocket network listeners (WP-4.4)", () => {
  beforeEach(() => {
    FakeWebSocket.instances = [];
    vi.stubGlobal("WebSocket", FakeWebSocket);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const networkCalls = (spy: ReturnType<typeof vi.spyOn>) =>
    spy.mock.calls.filter(
      ([type]) => type === "online" || type === "offline",
    ).length;

  it("keeps the window listener count stable across connect/disconnect cycles", () => {
    const addSpy = vi.spyOn(window, "addEventListener");
    const removeSpy = vi.spyOn(window, "removeEventListener");

    for (let i = 0; i < 3; i++) {
      const connection = connectToJob(`job-${i}`, "deep-research");
      connection.disconnect();
    }

    expect(networkCalls(addSpy)).toBe(6); // online + offline per connection
    expect(networkCalls(removeSpy)).toBe(6); // ...and both removed again
  });

  it("does not reconnect a user-closed connection when the browser comes online", () => {
    const connection = connectToJob("job-closed", "deep-research");
    expect(FakeWebSocket.instances).toHaveLength(1);

    connection.disconnect();
    window.dispatchEvent(new Event("online"));

    expect(FakeWebSocket.instances).toHaveLength(1); // no zombie socket
  });

  it("pauses on offline and resumes on online while the job is still tracked", () => {
    const connection = connectToJob("job-paused", "deep-research");
    expect(FakeWebSocket.instances).toHaveLength(1);

    window.dispatchEvent(new Event("offline"));
    window.dispatchEvent(new Event("online"));

    expect(FakeWebSocket.instances).toHaveLength(2); // one reconnect
    connection.disconnect();
  });
});
