// frontend/src/components/KBEditor/hooks/jobs/presentJobResult.ts
// Dispatcher for finished-job presentation: try the normalized
// Agent-Output-Contract path first, then fall back to the legacy
// per-kind parsers.

import { errorLog } from "../../utils/debug";
import { presentDocumentReview } from "./presentDocumentReview";
import { presentImprovement } from "./presentImprovement";
import { presentKbArticle } from "./presentKbArticle";
import { presentNormalized } from "./presentNormalized";
import { presentResearch } from "./presentResearch";
import { presentRootCause } from "./presentRootCause";
import type { UIManagedJob, ViewResultsHandler } from "./types";

export function presentJobResult(
  job: UIManagedJob,
  view: ViewResultsHandler,
): void {
  try {
    if (presentNormalized(job, view)) {
      return;
    }

    const { jobType } = job;
    if (jobType === "rootcause") {
      presentRootCause(job, view);
    } else if (jobType === "kbit") {
      presentKbArticle(job, view);
    } else if (jobType === "document-review") {
      presentDocumentReview(job, view);
    } else if (jobType === "improve" || jobType === "dual-improve") {
      presentImprovement(job, view);
    } else {
      // Default for 'deep-research', 'standard-research'
      presentResearch(job, view);
    }
  } catch (error) {
    errorLog("Error in viewJobResults processing", error);
    view(
      "Results Error",
      `<h2>Error Displaying Results</h2><p>There was an error processing the results.</p>`,
      [],
    );
  }
}
