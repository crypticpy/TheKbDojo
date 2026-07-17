import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { JobWebSocketCallbacks } from "../jobWebSocket";

vi.mock("../jobWebSocket", () => ({
  connectToJob: vi.fn(),
  default: vi.fn(),
}));

vi.mock("../../components/KBEditor/utils/api", () => ({
  fetchResearchJobStatus: vi.fn(),
}));

/**
 * JobManager is a module-level singleton, so each test gets a fresh
 * instance via vi.resetModules() + a dynamic import.
 */
async function setup() {
  const jobWebSocketModule = await import("../jobWebSocket");
  const apiModule = await import("../../components/KBEditor/utils/api");
  const { default: jobManager } = await import("../JobManager");

  const connectToJob = jobWebSocketModule.connectToJob as unknown as ReturnType<
    typeof vi.fn
  >;
  const fetchResearchJobStatus =
    apiModule.fetchResearchJobStatus as unknown as ReturnType<typeof vi.fn>;

  let capturedCallbacks: JobWebSocketCallbacks = {};
  connectToJob.mockImplementation(
    (_jobId: string, _jobType: string, callbacks: JobWebSocketCallbacks) => {
      capturedCallbacks = callbacks;
      return {
        disconnect: vi.fn(),
        sendMessage: vi.fn(),
        isActive: () => true,
      };
    },
  );

  return {
    jobManager,
    connectToJob,
    fetchResearchJobStatus,
    getCallbacks: () => capturedCallbacks,
  };
}

describe("JobManager", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("WP-1.5 REST polling fallback", () => {
    it("registers onFallback and starts polling that applies updates via the shared message-application path", async () => {
      const { jobManager, fetchResearchJobStatus, getCallbacks } =
        await setup();

      jobManager.initiateJob("job-1", "deep-research", {
        status: "connecting",
      });

      const callbacks = getCallbacks();
      expect(callbacks.onFallback).toBeTypeOf("function");

      fetchResearchJobStatus.mockResolvedValue({
        status: "searching",
        progress: "50%",
      });

      callbacks.onFallback!();
      await vi.advanceTimersByTimeAsync(5000);

      const job = jobManager.getJob("job-1");
      expect(fetchResearchJobStatus).toHaveBeenCalledWith("job-1");
      expect(job?.status).toBe("searching");
      expect(job?.progress).toBe("50%");
    });

    it("stops polling once a terminal status arrives", async () => {
      const { jobManager, fetchResearchJobStatus, getCallbacks } =
        await setup();

      jobManager.initiateJob("job-1", "deep-research", {
        status: "connecting",
      });
      const callbacks = getCallbacks();

      fetchResearchJobStatus.mockResolvedValue({
        status: "completed",
        result: { research_summary: "done" },
      });

      callbacks.onFallback!();
      await vi.advanceTimersByTimeAsync(5000);

      expect(jobManager.getJob("job-1")?.status).toBe("completed");

      fetchResearchJobStatus.mockClear();
      await vi.advanceTimersByTimeAsync(20000);
      expect(fetchResearchJobStatus).not.toHaveBeenCalled();
    });

    it("marks the job failed after 5 consecutive poll failures", async () => {
      const { jobManager, fetchResearchJobStatus, getCallbacks } =
        await setup();

      jobManager.initiateJob("job-1", "deep-research", {
        status: "connecting",
      });
      const callbacks = getCallbacks();

      fetchResearchJobStatus.mockRejectedValue(new Error("network down"));

      callbacks.onFallback!();
      // 5 poll intervals = 5 consecutive failures
      await vi.advanceTimersByTimeAsync(5 * 5000);

      const job = jobManager.getJob("job-1");
      expect(fetchResearchJobStatus).toHaveBeenCalledTimes(5);
      expect(job?.status).toBe("failed");
      expect(job?.error).toBe(
        "Lost contact with the server — the job may still be running. Please refresh.",
      );

      // Polling must have stopped after the 5th failure
      fetchResearchJobStatus.mockClear();
      await vi.advanceTimersByTimeAsync(20000);
      expect(fetchResearchJobStatus).not.toHaveBeenCalled();
    });

    it("never polls once the socket reconnects (onOpen clears the poller)", async () => {
      const { jobManager, fetchResearchJobStatus, getCallbacks } =
        await setup();

      jobManager.initiateJob("job-1", "deep-research", {
        status: "connecting",
      });
      const callbacks = getCallbacks();

      fetchResearchJobStatus.mockResolvedValue({ status: "searching" });
      callbacks.onFallback!();

      // Socket comes back before the first poll tick fires
      callbacks.onOpen!();

      await vi.advanceTimersByTimeAsync(20000);
      expect(fetchResearchJobStatus).not.toHaveBeenCalled();
      expect(jobManager.getJob("job-1")?.status).toBe("connected");
    });

    it("clears the poller on disconnectJob and clearJob", async () => {
      const { jobManager, fetchResearchJobStatus, getCallbacks } =
        await setup();

      jobManager.initiateJob("job-1", "deep-research", {
        status: "connecting",
      });
      const callbacks = getCallbacks();
      fetchResearchJobStatus.mockResolvedValue({ status: "searching" });

      callbacks.onFallback!();
      jobManager.clearJob("job-1");

      fetchResearchJobStatus.mockClear();
      await vi.advanceTimersByTimeAsync(20000);
      expect(fetchResearchJobStatus).not.toHaveBeenCalled();
      expect(jobManager.getJob("job-1")).toBeUndefined();
    });
  });

  describe("WP-1.6 error normalization and progress:0", () => {
    it("extracts .content from an AgentContent-shaped error object", async () => {
      const { jobManager, getCallbacks } = await setup();

      jobManager.initiateJob("job-1", "deep-research", {
        status: "connecting",
      });
      const callbacks = getCallbacks();

      callbacks.onMessage!({ error: { content: "boom", format: "text" } });

      expect(jobManager.getJob("job-1")?.error).toBe("boom");
    });

    it("JSON-stringifies an arbitrary error object", async () => {
      const { jobManager, getCallbacks } = await setup();

      jobManager.initiateJob("job-1", "deep-research", {
        status: "connecting",
      });
      const callbacks = getCallbacks();

      const errObj = { code: 500, detail: "oops" };
      callbacks.onMessage!({ error: errObj });

      expect(jobManager.getJob("job-1")?.error).toBe(JSON.stringify(errObj));
    });

    it("propagates progress: 0 instead of dropping it as falsy", async () => {
      const { jobManager, getCallbacks } = await setup();

      jobManager.initiateJob("job-1", "deep-research", {
        status: "connecting",
      });
      const callbacks = getCallbacks();

      callbacks.onMessage!({ status: "searching", progress: 0 });

      expect(jobManager.getJob("job-1")?.progress).toBe(0);
    });
  });
});
