// frontend/src/components/KBEditor/hooks/jobs/types.ts
// Shared types for the job-tracking hook family (WP-5.2 split of
// useResearchJobs). Import these from `hooks/useResearchJobs` when
// outside the jobs package — it re-exports the public ones.

import type { ManagedJob } from "../../../../services/JobManager";
import type { AgentContent } from "../../types";

// Job kinds launched by this hook (mirrors jobManager.initiateJob kinds).
export type JobKind =
  | "deep-research"
  | "standard-research"
  | "rootcause"
  | "log-analysis"
  | "kbit"
  | "document-review"
  | "improve"
  | "dual-improve";

// Define a more specific type for our hook's job representation, aligning with ManagedJob
// but potentially including additional UI-specific fields if needed later.
// For now, let's make it very similar to ManagedJob, with `job_id` alias.
export interface UIManagedJob extends Omit<ManagedJob, "jobId"> {
  job_id: string; // Alias for jobId for consistency with existing code
  query?: string; // Specific to research jobs, for display
  completionNotified?: boolean; // To prevent multiple notifications
  created_at?: number; // Match for backend API compatibility
  // search_queries might be part of `result` or a specific field in ManagedJob if generalized
  search_queries?: Array<{
    index: number;
    query: string;
    status: string;
    characters?: number;
    total?: number;
    visibleSince?: number;
  }>;
}

// State for the reducer
export interface JobsState {
  researchJobs: Record<string, UIManagedJob>;
  activeJobs: string[];
  completedJobs: string[];
  failedJobs: string[];
}

// Action types for the reducer
export type JobsAction =
  | { type: "UPDATE_JOBS"; payload: Map<string, ManagedJob> }
  | { type: "MARK_NOTIFIED"; jobId: string }
  | { type: "CLEAR_JOB"; jobId: string };

// Callback the editor supplies to display a finished job's results.
export type ViewResultsHandler = (
  title: string,
  content: AgentContent | string | null,
  sources: any[],
) => void;
