// frontend/src/components/KBEditor/hooks/jobs/useJobStarters.ts
// Per-kind job starters over one shared launch primitive: every kind
// follows the same arc — validate input, announce the launch, call the
// backend, register the job with JobManager, open the jobs panel — so
// each starter is a declarative LaunchPlan and the primitive owns the
// mechanics (toasts, error handling, registration).

import { useCallback, useMemo } from "react";
import { useToast } from "@chakra-ui/react";
import {
  startAsyncResearch,
  startRootCauseAnalysis,
  initiateStandardResearchApi,
  startAsyncImprove,
  startAsyncDualImprove,
  startLogAnalysisJob,
} from "../../utils/api";
import jobManager from "../../../../services/JobManager";
import { errorLog } from "../../utils/debug";
import type { JobKind } from "./types";

export interface JobStarters {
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
}

interface LaunchOutcome {
  job_id: string;
  status?: string;
}

interface LaunchPlan {
  kind: JobKind;
  startToast: { title: string; description: string };
  failureLog: string;
  failureToast: { title: string; fallback: string };
  invoke: () => Promise<LaunchOutcome>;
  // Job fields registered with JobManager alongside createdAt.
  jobFields: (outcome: LaunchOutcome) => {
    status: string;
    progress: string;
    query: string;
  };
}

// Legacy endpoints without a utils/api wrapper yet (kb-it, review).
async function postJson(path: string, body: unknown): Promise<LaunchOutcome> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const errorData = await response.text();
    throw new Error(`HTTP error ${response.status}: ${errorData}`);
  }
  return response.json();
}

export function useJobStarters(onJobsPanelOpen: () => void): JobStarters {
  const toast = useToast();

  // Input-validation rejection: warn and skip the launch.
  const rejectMissing = useCallback(
    (title: string, description: string) => {
      toast({ title, description, status: "warning", duration: 3000 });
    },
    [toast],
  );

  const launch = useCallback(
    async (plan: LaunchPlan): Promise<void> => {
      toast({
        ...plan.startToast,
        status: "info",
        duration: 4000,
        isClosable: true,
      });
      try {
        const outcome = await plan.invoke();
        jobManager.initiateJob(outcome.job_id, plan.kind, {
          ...plan.jobFields(outcome),
          createdAt: Date.now(),
        });
        onJobsPanelOpen();
      } catch (error: any) {
        errorLog(plan.failureLog, error);
        toast({
          title: plan.failureToast.title,
          description: error.message || plan.failureToast.fallback,
          status: "error",
          duration: 5000,
        });
      }
    },
    [toast, onJobsPanelOpen],
  );

  const startResearch = useCallback(
    async (query: string, contextText: string) => {
      if (!query) {
        rejectMissing("Query Required", "Please enter a research query");
        return;
      }
      await launch({
        kind: "deep-research",
        startToast: {
          title: "Starting Deep Research",
          description: "Your request is being processed...",
        },
        failureLog: "Error starting deep research",
        failureToast: {
          title: "Deep Research Failed",
          fallback: "Failed to start deep research job",
        },
        invoke: () => startAsyncResearch(query, contextText),
        jobFields: ({ status }) => ({
          status: status || "initiating",
          progress: "Job initiated, connecting...",
          query,
        }),
      });
    },
    [launch, rejectMissing],
  );

  const startStandardResearch = useCallback(
    async (query: string, contextText: string = "") => {
      if (!query) {
        rejectMissing("Query Required", "Please enter a research query");
        return;
      }
      await launch({
        kind: "standard-research",
        startToast: {
          title: "Starting Standard Research",
          description: "Your request is being processed...",
        },
        failureLog: "Error starting standard research",
        failureToast: {
          title: "Standard Research Failed",
          fallback: "Failed to start standard research job",
        },
        invoke: () => initiateStandardResearchApi(query, contextText),
        jobFields: ({ status }) => ({
          status: status || "initiating",
          progress: "Job initiated, connecting...",
          query,
        }),
      });
    },
    [launch, rejectMissing],
  );

  const startRootCause = useCallback(
    async (
      issueDescription: string,
      editorContent: string,
      contextText?: string,
    ) => {
      if (!issueDescription) {
        rejectMissing(
          "Issue Description Required",
          "Please provide an issue description",
        );
        return;
      }
      await launch({
        kind: "rootcause",
        startToast: {
          title: "Starting Root Cause Analysis",
          description: "Your analysis is being processed...",
        },
        failureLog: "Error starting root cause analysis",
        failureToast: {
          title: "Root Cause Analysis Failed",
          fallback: "Failed to start analysis job",
        },
        invoke: () =>
          startRootCauseAnalysis(issueDescription, editorContent, contextText),
        jobFields: ({ status }) => ({
          status: status || "initiating",
          progress: "Job initiated, connecting...",
          query:
            "Root Cause Analysis: " + issueDescription.substring(0, 30) + "...",
        }),
      });
    },
    [launch, rejectMissing],
  );

  const startLogAnalysis = useCallback(
    async (logText: string, prompt: string) => {
      if (!logText) {
        rejectMissing("Logs required", "Please provide logs to analyze.");
        return;
      }
      await launch({
        kind: "log-analysis",
        startToast: {
          title: "Starting log analysis",
          description: "Parsing logs and gathering remediation guidance...",
        },
        failureLog: "Error starting log analysis",
        failureToast: {
          title: "Log analysis failed",
          fallback: "Unable to start log analysis job",
        },
        invoke: () => startLogAnalysisJob(logText, prompt),
        jobFields: ({ status }) => ({
          status: status || "initiating",
          progress: "Job initiated, connecting...",
          query: prompt ? prompt.substring(0, 80) : "Log analysis",
        }),
      });
    },
    [launch, rejectMissing],
  );

  const startKBIT = useCallback(
    async (content: string) => {
      if (!content) {
        rejectMissing("Content Required", "Please provide content for KB article");
        return;
      }
      await launch({
        kind: "kbit",
        startToast: {
          title: "Starting KB Article Generation",
          description: "Creating ServiceNow KCS format article...",
        },
        failureLog: "Error starting KB-IT job",
        failureToast: {
          title: "KB-IT Failed",
          fallback: "Failed to start KB article generation",
        },
        invoke: () => postJson("/api/ai/kb-it", { query: content }),
        jobFields: ({ status }) => ({
          status: status || "queued",
          progress: "Job initiated, connecting...",
          query: "KB-IT Article Generation",
        }),
      });
    },
    [launch, rejectMissing],
  );

  const startDocumentReview = useCallback(
    async (fullContent: string) => {
      if (!fullContent) {
        rejectMissing("Content Required", "Cannot review an empty document");
        return;
      }
      await launch({
        kind: "document-review",
        startToast: {
          title: "Starting Document Review",
          description: "AI is reviewing the entire document...",
        },
        failureLog: "Error starting document review",
        failureToast: {
          title: "Document Review Failed",
          fallback: "Failed to start document review job",
        },
        invoke: () =>
          postJson("/api/ai/async-full-document-review", {
            full_content: fullContent,
          }),
        jobFields: ({ status }) => ({
          status: status || "queued",
          progress: "Job initiated, connecting...",
          query: "Full Document Review",
        }),
      });
    },
    [launch, rejectMissing],
  );

  const startImprove = useCallback(
    async (selectedText: string, prompt: string) => {
      if (!selectedText) {
        rejectMissing("Text Required", "Please select text to improve");
        return;
      }
      await launch({
        kind: "improve",
        startToast: {
          title: "Starting Text Improvement",
          description: "Processing your improvement request...",
        },
        failureLog: "Error starting improve job",
        failureToast: {
          title: "Improvement Failed",
          fallback: "Failed to start improvement job",
        },
        invoke: () => startAsyncImprove(selectedText, prompt),
        jobFields: () => ({
          status: "queued", // Will be shown as "processing" in UI
          progress: "", // No progress text for improve jobs
          query: `${prompt.substring(0, 100)}`,
        }),
      });
    },
    [launch, rejectMissing],
  );

  const startDualImprove = useCallback(
    async (selectedText: string, prompt: string) => {
      if (!selectedText) {
        rejectMissing("Text Required", "Please select text to improve");
        return;
      }
      await launch({
        kind: "dual-improve",
        startToast: {
          title: "Starting Dual Improvement",
          description: "Creating multiple improvement options...",
        },
        failureLog: "Error starting dual improve job",
        failureToast: {
          title: "Dual Improvement Failed",
          fallback: "Failed to start dual improvement job",
        },
        invoke: () => startAsyncDualImprove(selectedText, prompt),
        jobFields: () => ({
          status: "queued", // Will be shown as "processing" in UI
          progress: "", // No progress text for improve jobs
          query: `${prompt.substring(0, 100)}`,
        }),
      });
    },
    [launch, rejectMissing],
  );

  return useMemo(
    () => ({
      startResearch,
      startStandardResearch,
      startRootCause,
      startLogAnalysis,
      startKBIT,
      startDocumentReview,
      startImprove,
      startDualImprove,
    }),
    [
      startResearch,
      startStandardResearch,
      startRootCause,
      startLogAnalysis,
      startKBIT,
      startDocumentReview,
      startImprove,
      startDualImprove,
    ],
  );
}
