import { describe, it, expect } from "vitest";

import { jobsReducer, JobsState } from "../useResearchJobs";
import { ManagedJob } from "../../../../services/JobManager";

const emptyState: JobsState = {
  researchJobs: {},
  activeJobs: [],
  completedJobs: [],
  failedJobs: [],
};

const makeJob = (overrides: Partial<ManagedJob>): ManagedJob => ({
  jobId: "job-1",
  jobType: "deep-research",
  status: "connected",
  progress: 0,
  createdAt: Date.now(),
  updatedAt: Date.now(),
  subscribers: new Set(),
  ...overrides,
});

describe("jobsReducer UPDATE_JOBS bucketing (WP-1.4)", () => {
  it("keeps a 'disconnected' job in activeJobs, not completed/failed", () => {
    const job = makeJob({ status: "disconnected" });
    const payload = new Map([[job.jobId, job]]);

    const next = jobsReducer(emptyState, { type: "UPDATE_JOBS", payload });

    expect(next.activeJobs).toContain(job.jobId);
    expect(next.completedJobs).not.toContain(job.jobId);
    expect(next.failedJobs).not.toContain(job.jobId);
  });

  it("keeps a 'connecting' job in activeJobs", () => {
    const job = makeJob({ status: "connecting" });
    const payload = new Map([[job.jobId, job]]);

    const next = jobsReducer(emptyState, { type: "UPDATE_JOBS", payload });

    expect(next.activeJobs).toContain(job.jobId);
  });

  it("excludes 'initiating' and 'pending_initiation' from all buckets", () => {
    const initiating = makeJob({ jobId: "job-init", status: "initiating" });
    const pending = makeJob({
      jobId: "job-pending",
      status: "pending_initiation",
    });
    const payload = new Map([
      [initiating.jobId, initiating],
      [pending.jobId, pending],
    ]);

    const next = jobsReducer(emptyState, { type: "UPDATE_JOBS", payload });

    expect(next.activeJobs).not.toContain(initiating.jobId);
    expect(next.activeJobs).not.toContain(pending.jobId);
    expect(next.completedJobs).toHaveLength(0);
    expect(next.failedJobs).toHaveLength(0);
  });

  it("propagates progress: 0 instead of dropping it as falsy", () => {
    const job = makeJob({ status: "connected", progress: 0 });
    const payload = new Map([[job.jobId, job]]);

    const next = jobsReducer(emptyState, { type: "UPDATE_JOBS", payload });

    expect(next.researchJobs[job.jobId].progress).toBe(0);
  });

  it("still buckets completed/failed jobs correctly", () => {
    const completed = makeJob({ jobId: "job-done", status: "completed" });
    const failed = makeJob({ jobId: "job-fail", status: "failed" });
    const payload = new Map([
      [completed.jobId, completed],
      [failed.jobId, failed],
    ]);

    const next = jobsReducer(emptyState, { type: "UPDATE_JOBS", payload });

    expect(next.completedJobs).toContain(completed.jobId);
    expect(next.failedJobs).toContain(failed.jobId);
    expect(next.activeJobs).toHaveLength(0);
  });

  it("buckets an 'interrupted' job as terminal, not active (Stage 6)", () => {
    const interrupted = makeJob({ jobId: "job-int", status: "interrupted" });
    const payload = new Map([[interrupted.jobId, interrupted]]);

    const next = jobsReducer(emptyState, { type: "UPDATE_JOBS", payload });

    expect(next.failedJobs).toContain(interrupted.jobId);
    expect(next.activeJobs).not.toContain(interrupted.jobId);
    expect(next.completedJobs).not.toContain(interrupted.jobId);
  });
});
