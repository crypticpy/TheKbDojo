// frontend/src/components/KBEditor/hooks/jobs/presentImprovement.ts
// Legacy improve/dual-improve presentation: wraps the version list in
// the special __isImprovement payload the results modal recognizes.

import { normalizeAgentContent } from "../../utils/agentContent";
import { AgentContent } from "../../types";
import { debugLog } from "../../utils/debug";
import type { UIManagedJob, ViewResultsHandler } from "./types";

export function presentImprovement(
  job: UIManagedJob,
  view: ViewResultsHandler,
): void {
  const { jobType } = job;
  debugLog(`Processing ${jobType} results`);

  // Define type for improve results
  interface ImproveResult {
    improved_text?: AgentContent | string;
    original_text?: string;
    versions?: Array<{
      version_id: string;
      description: string;
      improved_text: AgentContent | string;
    }>;
  }

  // Parse the result if needed
  let parsedResult: ImproveResult = {};
  if (typeof job.result === "string") {
    try {
      parsedResult = JSON.parse(job.result) as ImproveResult;
    } catch (e) {
      // If parsing fails, treat as plain string
      view(
        "Improvement Results",
        job.result || "<p>No improvement available</p>",
        [],
      );
      return;
    }
  } else if (job.result && typeof job.result === "object") {
    parsedResult = job.result as ImproveResult;
  }

  // Handle both improve and dual-improve the same way
  if (
    (jobType === "improve" || jobType === "dual-improve") &&
    parsedResult.versions
  ) {
    const normalizedVersions = parsedResult.versions.map((version) => ({
      ...version,
      improved_text: normalizeAgentContent(version.improved_text),
    }));

    // Pass the versions data to the modal in the proper format
    // Create a special content structure that the modal can recognize
    const improvementData = {
      __isImprovement: true,
      versions: normalizedVersions,
      originalText: parsedResult.original_text || "",
    };

    // Pass the improvement data as stringified JSON in the content
    // The KBEditor will need to detect this and extract the versions
    view(
      "Improvement Options",
      JSON.stringify(improvementData),
      [], // No sources
    );
  } else {
    // Fallback
    view("Improvement Results", "<p>No improvement data available</p>", []);
  }
}
