import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  toast: vi.fn(),
  startAsyncResearch: vi.fn(),
  initiateJob: vi.fn(),
}));

vi.mock("@chakra-ui/react", () => ({
  useToast: () => mocks.toast,
  useDisclosure: () => ({
    isOpen: false,
    onOpen: vi.fn(),
    onClose: vi.fn(),
  }),
}));

vi.mock("../../utils/api", () => ({
  startAsyncResearch: mocks.startAsyncResearch,
  startRootCauseAnalysis: vi.fn(),
  initiateStandardResearchApi: vi.fn(),
  startAsyncImprove: vi.fn(),
  startAsyncDualImprove: vi.fn(),
  startLogAnalysisJob: vi.fn(),
}));

vi.mock("../../../../services/JobManager", () => ({
  default: {
    initiateJob: mocks.initiateJob,
    subscribeToAll: vi.fn(() => () => {}),
    clearJob: vi.fn(),
  },
}));

import { useResearchJobs } from "../useResearchJobs";

describe("useResearchJobs launch guard (WP-4.1)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("a double-invoke of startResearch while pending produces one job", async () => {
    let resolveLaunch!: (value: { job_id: string; status: string }) => void;
    mocks.startAsyncResearch.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLaunch = resolve;
        }),
    );

    const { result } = renderHook(() => useResearchJobs(vi.fn()));

    let first!: Promise<void>;
    let second!: Promise<void>;
    act(() => {
      first = result.current.startResearch("query", "context");
      second = result.current.startResearch("query", "context");
    });

    expect(result.current.submitting.has("deep-research")).toBe(true);

    await act(async () => {
      resolveLaunch({ job_id: "job-1", status: "queued" });
      await Promise.all([first, second]);
    });

    expect(mocks.startAsyncResearch).toHaveBeenCalledTimes(1);
    expect(mocks.initiateJob).toHaveBeenCalledTimes(1);
    expect(result.current.submitting.has("deep-research")).toBe(false);
  });

  it("releases the guard after a launch fails, allowing a retry", async () => {
    mocks.startAsyncResearch.mockRejectedValueOnce(new Error("boom"));
    mocks.startAsyncResearch.mockResolvedValueOnce({
      job_id: "job-2",
      status: "queued",
    });

    const { result } = renderHook(() => useResearchJobs(vi.fn()));

    await act(async () => {
      await result.current.startResearch("query", "context");
    });
    expect(mocks.initiateJob).not.toHaveBeenCalled();
    expect(result.current.submitting.has("deep-research")).toBe(false);

    await act(async () => {
      await result.current.startResearch("query", "context");
    });
    expect(mocks.startAsyncResearch).toHaveBeenCalledTimes(2);
    expect(mocks.initiateJob).toHaveBeenCalledTimes(1);
  });

  it("guards each job kind independently", async () => {
    let resolveLaunch!: (value: { job_id: string; status: string }) => void;
    mocks.startAsyncResearch.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLaunch = resolve;
        }),
    );

    const { result } = renderHook(() => useResearchJobs(vi.fn()));

    let launch!: Promise<void>;
    act(() => {
      launch = result.current.startResearch("query", "context");
    });

    expect(result.current.submitting.has("deep-research")).toBe(true);
    expect(result.current.submitting.has("standard-research")).toBe(false);

    await act(async () => {
      resolveLaunch({ job_id: "job-3", status: "queued" });
      await launch;
    });
  });
});
