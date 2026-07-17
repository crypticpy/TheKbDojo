// frontend/src/components/KBEditor/hooks/jobs/jobsReducer.ts
// Reducer for the job-tracking state (WP-5.2 split of useResearchJobs).

import type { JobsAction, JobsState, UIManagedJob } from "./types";

// Reducer function to handle state updates
// Exported for unit testing.
export function jobsReducer(state: JobsState, action: JobsAction): JobsState {
  switch (action.type) {
    case "UPDATE_JOBS": {
      const newResearchJobs: Record<string, UIManagedJob> = {};
      const newActiveJobs: string[] = [];
      const newCompletedJobs: string[] = [];
      const newFailedJobs: string[] = [];

      action.payload.forEach((job) => {
        const existingUiJob = state.researchJobs[job.jobId];
        const uiJob: UIManagedJob = {
          ...job,
          job_id: job.jobId,
          query: existingUiJob?.query || job.query,
          search_queries:
            existingUiJob?.search_queries ||
            (job.result as any)?.search_queries ||
            [],
          completionNotified: existingUiJob?.completionNotified || false,
          created_at: job.createdAt,
        };
        newResearchJobs[job.jobId] = uiJob;

        if (
          job.status === "completed" ||
          job.status === "error" ||
          job.status === "failed" ||
          job.status === "cancelled" ||
          job.status === "interrupted"
        ) {
          if (job.status === "completed") {
            newCompletedJobs.push(job.jobId);
          } else {
            newFailedJobs.push(job.jobId);
          }
        } else if (
          job.status !== "initiating" &&
          job.status !== "pending_initiation"
        ) {
          // "disconnected" and "connecting" are still active — the job is
          // still running server-side even if the socket dropped.
          newActiveJobs.push(job.jobId);
        }
      });

      return {
        researchJobs: newResearchJobs,
        activeJobs: newActiveJobs,
        completedJobs: newCompletedJobs,
        failedJobs: newFailedJobs,
      };
    }
    case "MARK_NOTIFIED": {
      const job = state.researchJobs[action.jobId];
      if (!job) {
        return state;
      }
      return {
        ...state,
        researchJobs: {
          ...state.researchJobs,
          [action.jobId]: { ...job, completionNotified: true },
        },
      };
    }
    case "CLEAR_JOB": {
      const { [action.jobId]: _, ...remainingJobs } = state.researchJobs;
      return {
        ...state,
        researchJobs: remainingJobs,
        activeJobs: state.activeJobs.filter((id) => id !== action.jobId),
        completedJobs: state.completedJobs.filter((id) => id !== action.jobId),
        failedJobs: state.failedJobs.filter((id) => id !== action.jobId),
      };
    }
    default:
      return state;
  }
}
