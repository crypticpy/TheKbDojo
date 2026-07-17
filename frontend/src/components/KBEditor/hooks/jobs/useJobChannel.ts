// frontend/src/components/KBEditor/hooks/jobs/useJobChannel.ts
// Shared job-channel primitive: bridges the JobManager service (job
// registration + WebSocket updates + polling fallback, WP-1.5) into
// reducer-managed React state.

import { Dispatch, useCallback, useEffect, useReducer } from "react";
import jobManager, { ManagedJob } from "../../../../services/JobManager";
import { debugLog } from "../../utils/debug";
import { jobsReducer } from "./jobsReducer";
import type { JobsAction, JobsState } from "./types";

export interface JobChannel {
  state: JobsState;
  dispatch: Dispatch<JobsAction>;
  clearJobTracking: (jobId: string) => void;
}

export function useJobChannel(): JobChannel {
  // Use reducer for atomic state updates
  const [state, dispatch] = useReducer(jobsReducer, {
    researchJobs: {},
    activeJobs: [],
    completedJobs: [],
    failedJobs: [],
  });

  // Effect hook to subscribe to JobManager
  useEffect(() => {
    const handleJobUpdate = (allJobs: Map<string, ManagedJob>) => {
      debugLog("JobManager update received in useResearchJobs", allJobs);

      // Dispatch the update to the reducer
      dispatch({ type: "UPDATE_JOBS", payload: allJobs });
    };

    const unsubscribe = jobManager.subscribeToAll(handleJobUpdate);
    debugLog("Subscribed to JobManager in useResearchJobs");

    // Cleanup subscription on unmount
    return () => {
      debugLog("Unsubscribing from JobManager in useResearchJobs");
      unsubscribe();
    };
  }, []); // No dependencies needed - reducer handles all state

  // Function to clear a job from JobManager
  const clearJobTracking = useCallback((jobId: string) => {
    debugLog(`Clearing job tracking for ${jobId} via JobManager`);
    jobManager.clearJob(jobId);
    dispatch({ type: "CLEAR_JOB", jobId });
  }, []);

  return { state, dispatch, clearJobTracking };
}
