// frontend/src/components/KBEditor/hooks/jobs/presentNormalized.ts
// Agent-Output-Contract-first presentation: when a job result already
// carries normalized AgentContent payloads, render through the shared
// agentContent helpers and skip the legacy per-kind parsing entirely.

import { AgentContent, Source } from "../../types";
import {
  normalizeAgentContent,
  renderAgentContent,
} from "../../utils/agentContent";
import { debugLog } from "../../utils/debug";
import type { UIManagedJob, ViewResultsHandler } from "./types";

export const sourcesFromPayload = (resultPayload: any): Source[] =>
  Array.isArray(resultPayload?.sources)
    ? (resultPayload.sources as Source[]).filter((s) => s && (s.title || s.url))
    : [];

const toAgentContent = (value: unknown, jobId: string): AgentContent | null => {
  if (value === null || value === undefined) {
    return null;
  }
  try {
    return normalizeAgentContent(value as AgentContent | string);
  } catch (error) {
    debugLog("Failed to normalize agent content from job result", {
      jobId,
      error,
    });
    return null;
  }
};

// Returns true when the result was displayed via the normalized path;
// false hands off to the legacy per-kind presenters.
export function presentNormalized(
  job: UIManagedJob,
  view: ViewResultsHandler,
): boolean {
  const { jobType, job_id: jobId } = job;
  const resultPayload = job.result as any;
  const sourcesFromResult = sourcesFromPayload(resultPayload);

  if (!resultPayload) {
    return false;
  }

  if (
    jobType === "rootcause" &&
    (resultPayload.analysis_summary || resultPayload.solution_steps)
  ) {
    const analysis = toAgentContent(resultPayload.analysis_summary, jobId);
    const solution = toAgentContent(resultPayload.solution_steps, jobId);
    if (analysis || solution) {
      const analysisHtml = analysis ? renderAgentContent(analysis).html : "";
      const solutionHtml = solution ? renderAgentContent(solution).html : "";
      const causesHtml = Array.isArray(resultPayload.possible_causes)
        ? `<h3>Root Causes Identified</h3><ol>${resultPayload.possible_causes
            .map((cause: unknown) => {
              const causeContent = renderAgentContent(
                normalizeAgentContent(cause as AgentContent | string),
              ).html;
              return `<li>${causeContent}</li>`;
            })
            .join("")}</ol>`
        : "";
      const combinedContent: AgentContent = {
        content: `<div class="root-cause-analysis"><h2>Root Cause Analysis</h2>${analysisHtml}${causesHtml}${solutionHtml}</div>`,
        format: "html",
        metadata: { jobId },
      };
      view("Root Cause Analysis Results", combinedContent, sourcesFromResult);
      return true;
    }
  }

  if (
    (jobType === "review" || jobType === "document-review") &&
    resultPayload.reviewed_content
  ) {
    const reviewed = toAgentContent(resultPayload.reviewed_content, jobId);
    if (reviewed) {
      view("Full Document Review", reviewed, [] as Source[]);
      return true;
    }
  }

  if (jobType === "log-analysis" && resultPayload.analysis_report) {
    const reportContent = toAgentContent(resultPayload.analysis_report, jobId);
    if (reportContent) {
      view("Log Analysis Report", reportContent, sourcesFromResult);
      return true;
    }
  }

  const researchSummary = resultPayload.research_summary ?? resultPayload.content;
  const normalizedSummary = toAgentContent(researchSummary, jobId);
  if (normalizedSummary) {
    const modalTitle =
      jobType === "deep-research"
        ? "Deep Research Report"
        : jobType === "standard-research"
          ? "Research Summary"
          : jobType === "async-research"
            ? "Research Summary"
            : jobType === "research"
              ? "Research Summary"
              : "Agent Result";
    view(modalTitle, normalizedSummary, sourcesFromResult);
    return true;
  }

  return false;
}
