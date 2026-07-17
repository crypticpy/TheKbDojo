// frontend/src/components/KBEditor/hooks/useResearchJobs.ts
// Composition root for job tracking (WP-5.2 split): assembles the
// shared job channel, the WP-4.1 launch guard, the per-kind starters,
// and result presentation into the hook the editor consumes. The
// public surface (exports and return shape) is unchanged from the
// pre-split monolith; the pieces live under ./jobs/.

import { useCallback, useEffect, useMemo, useRef } from "react";
import { useToast, useDisclosure } from "@chakra-ui/react";
import { cancelResearchJob } from "../utils/api";
import { AgentContent } from "../types";
import { debugLog } from "../utils/debug";
import { presentJobResult } from "./jobs/presentJobResult";
import { useJobChannel } from "./jobs/useJobChannel";
import { useJobNotifications } from "./jobs/useJobNotifications";
import { useJobStarters } from "./jobs/useJobStarters";
import { useLaunchGuard } from "./jobs/useLaunchGuard";
import type { JobKind, UIManagedJob } from "./jobs/types";

// Stable re-exports: consumers and tests import these from this module.
export { jobsReducer } from "./jobs/jobsReducer";
export type { JobKind, JobsState, UIManagedJob } from "./jobs/types";

interface UseResearchJobsReturn {
  researchJobs: Record<string, UIManagedJob>;
  activeJobs: string[];
  completedJobs: string[];
  failedJobs: string[];
  isJobsPanelOpen: boolean;
  onJobsPanelOpen: () => void;
  onJobsPanelClose: () => void;
  startResearch: (query: string, contextText: string) => Promise<void>;
  startStandardResearch: (query: string, contextText?: string) => Promise<void>;
  startRootCause: (
    issueDescription: string,
    editorContent: string,
    contextText?: string,
  ) => Promise<void>;
  startLogAnalysis: (logText: string, prompt: string) => Promise<void>;
  startKBIT: (content: string) => Promise<void>;
  startDocumentReview: (fullContent: string) => Promise<void>;
  startImprove: (selectedText: string, prompt: string) => Promise<void>;
  startDualImprove: (selectedText: string, prompt: string) => Promise<void>;
  viewJobResults: (jobId: string) => void;
  clearJobTracking: (jobId: string) => void;
  cancelJob: (jobId: string) => Promise<void>; // Cancel a running job (WP-4.2)
  submitting: ReadonlySet<JobKind>; // Kinds with a launch currently in flight
}

export const useResearchJobs = (
  onViewResults: (
    title: string,
    content: AgentContent | string | null,
    sources: any[],
  ) => void,
): UseResearchJobsReturn => {
  const { state, dispatch, clearJobTracking } = useJobChannel();
  const toast = useToast();
  const viewJobResultsRef = useRef<(jobId: string) => void>();

  const {
    isOpen: isJobsPanelOpen,
    onOpen: onJobsPanelOpen,
    onClose: onJobsPanelClose,
  } = useDisclosure();

  const { submitting, guardLaunch } = useLaunchGuard();
  const starters = useJobStarters(onJobsPanelOpen);

  // Function to view a job's results
  const viewJobResults = useCallback(
    (jobId: string) => {
      const job = state.researchJobs[jobId];

      if (!job) {
        debugLog("Job not found in viewJobResults", jobId);
        return;
      }

      debugLog("viewJobResults called for job", { jobId, job });

      if (!job.result) {
        debugLog("Job has no result data or job not found", jobId);
        return;
      }

      debugLog("Job has result, preparing to show modal");
      onJobsPanelClose();
      // Small delay so the panel close lands before the modal opens.
      setTimeout(() => {
        debugLog("Opening modal for job results");
        presentJobResult(job, onViewResults);
      }, 500);
    },
    [onJobsPanelClose, onViewResults, state.researchJobs],
  );

  // Store viewJobResults in a ref to use in effect without causing re-subscriptions
  useEffect(() => {
    viewJobResultsRef.current = viewJobResults;
  }, [viewJobResults]);

  useJobNotifications({
    researchJobs: state.researchJobs,
    dispatch,
    onJobsPanelClose,
    viewJobResultsRef,
  });

  // Cancel a running job server-side, then drop it from tracking (WP-4.2).
  const cancelJob = useCallback(
    async (jobId: string) => {
      try {
        await cancelResearchJob(jobId);
      } catch (error) {
        // 404/409 mean the job already finished server-side — clearing
        // the local tracking is still the right outcome.
        debugLog(`Cancel request for ${jobId} did not apply`, error);
      }
      clearJobTracking(jobId);
      toast({
        title: "Job cancelled",
        status: "info",
        duration: 3000,
        isClosable: true,
      });
    },
    [clearJobTracking, toast],
  );

  // Guarded launchers: only one launch per kind can be in flight (WP-4.1).
  const guardedStarters = useMemo(
    () => ({
      startResearch: guardLaunch("deep-research", starters.startResearch),
      startStandardResearch: guardLaunch(
        "standard-research",
        starters.startStandardResearch,
      ),
      startRootCause: guardLaunch("rootcause", starters.startRootCause),
      startLogAnalysis: guardLaunch("log-analysis", starters.startLogAnalysis),
      startKBIT: guardLaunch("kbit", starters.startKBIT),
      startDocumentReview: guardLaunch(
        "document-review",
        starters.startDocumentReview,
      ),
      startImprove: guardLaunch("improve", starters.startImprove),
      startDualImprove: guardLaunch("dual-improve", starters.startDualImprove),
    }),
    [guardLaunch, starters],
  );

  return {
    researchJobs: state.researchJobs,
    activeJobs: state.activeJobs,
    completedJobs: state.completedJobs,
    failedJobs: state.failedJobs,
    isJobsPanelOpen,
    onJobsPanelOpen,
    onJobsPanelClose,
    ...guardedStarters,
    viewJobResults,
    clearJobTracking,
    cancelJob,
    submitting,
  };
};
