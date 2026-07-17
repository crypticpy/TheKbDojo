// frontend/src/components/KBEditor/hooks/jobs/useJobNotifications.ts
// Terminal-state notifications: toast on completion/failure/cancel and
// auto-display results for the self-presenting job kinds.

import { Dispatch, MutableRefObject, useEffect } from "react";
import { useToast } from "@chakra-ui/react";
import type { JobsAction, UIManagedJob } from "./types";

interface JobNotificationsParams {
  researchJobs: Record<string, UIManagedJob>;
  dispatch: Dispatch<JobsAction>;
  onJobsPanelClose: () => void;
  viewJobResultsRef: MutableRefObject<((jobId: string) => void) | undefined>;
}

export function useJobNotifications({
  researchJobs,
  dispatch,
  onJobsPanelClose,
  viewJobResultsRef,
}: JobNotificationsParams): void {
  const toast = useToast();

  useEffect(() => {
    Object.entries(researchJobs).forEach(([jobId, job]) => {
      if (
        (job.status === "completed" ||
          job.status === "error" ||
          job.status === "failed" ||
          job.status === "cancelled" ||
          job.status === "interrupted") &&
        !job.completionNotified
      ) {
        onJobsPanelClose();
        toast({
          title:
            job.status === "completed"
              ? `${job.jobType} Complete`
              : job.status === "cancelled"
                ? `${job.jobType} Cancelled`
                : job.status === "interrupted"
                  ? `${job.jobType} Interrupted`
                  : `${job.jobType} Failed`,
          description:
            job.status === "completed"
              ? job.job_id.startsWith("rootcause_") ||
                job.job_id.startsWith("improve_") ||
                job.job_id.startsWith("dual_improve_")
                ? "Displaying results automatically..."
                : "View results in panel."
              : job.status === "cancelled"
                ? "The job was cancelled."
                : job.error || "An unknown error occurred.",
          status:
            job.status === "completed"
              ? "success"
              : job.status === "cancelled"
                ? "info"
                : job.status === "interrupted"
                  ? "warning"
                  : "error",
          duration:
            job.status === "failed" ||
            job.status === "error" ||
            job.status === "interrupted"
              ? 5000
              : 3000,
          isClosable: true,
        });

        dispatch({ type: "MARK_NOTIFIED", jobId });

        if (
          job.status === "completed" &&
          (job.job_id.startsWith("rootcause_") ||
            job.job_id.startsWith("improve_") ||
            job.job_id.startsWith("dual_improve_")) &&
          job.result
        ) {
          setTimeout(() => viewJobResultsRef.current?.(job.job_id), 0);
        }
      }
    });
  }, [researchJobs, toast, onJobsPanelClose, dispatch, viewJobResultsRef]);
}
