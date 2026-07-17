// frontend/src/components/KBEditor/hooks/jobs/presentResearch.ts
// Legacy research presentation (deep-research, standard-research, and
// any other kind without a dedicated presenter).

import { AgentContent, Source } from "../../types";
import { debugLog } from "../../utils/debug";
import type { UIManagedJob, ViewResultsHandler } from "./types";

export function presentResearch(
  job: UIManagedJob,
  view: ViewResultsHandler,
): void {
  const { jobType } = job;
  debugLog(`Processing ${jobType} results`);

  // Define type for research results
  interface ResearchResult {
    research_summary?: AgentContent | string;
    sources?: Array<{
      title?: string;
      url?: string;
      vendor?: boolean;
    }>;
  }

  // Parse the result if needed
  let parsedResult: ResearchResult = {};
  if (typeof job.result === "string") {
    try {
      parsedResult = JSON.parse(job.result) as ResearchResult;
    } catch (e) {
      // If parsing fails, use the string as the research summary
      view(
        `${job.jobType.replace("-", " ")} Results`,
        job.result || "<p>No research summary available</p>",
        [],
      );
      return;
    }
  } else if (job.result && typeof job.result === "object") {
    parsedResult = job.result as ResearchResult;
  }

  // Extract research summary and sources safely
  const researchSummary =
    parsedResult?.research_summary || "<p>No research summary available</p>";
  const sources: Source[] = Array.isArray(parsedResult?.sources)
    ? parsedResult.sources
        .filter((s) => s && (s.title || s.url))
        .map((s) => ({
          title: s.title || "Unnamed Source",
          url: s.url || "#",
          is_vendor: s.vendor || false,
        }))
    : [];

  // Display the results
  view(`${job.jobType.replace("-", " ")} Results`, researchSummary, sources);
}
