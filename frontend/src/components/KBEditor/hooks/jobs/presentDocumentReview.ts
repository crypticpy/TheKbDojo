// frontend/src/components/KBEditor/hooks/jobs/presentDocumentReview.ts
// Legacy full-document-review presentation.

import { debugLog, errorLog } from "../../utils/debug";
import type { UIManagedJob, ViewResultsHandler } from "./types";

export function presentDocumentReview(
  job: UIManagedJob,
  view: ViewResultsHandler,
): void {
  debugLog("Processing document review results");
  let reviewedContent = "";
  try {
    // Define type for document review results
    interface DocumentReviewResult {
      reviewed_content?: string;
      review_type?: string;
      metadata?: {
        original_length?: number;
        reviewed_length?: number;
        processing_time?: number;
      };
    }

    // Parse the result if it's a string
    let parsedResult: DocumentReviewResult = {};
    if (typeof job.result === "string") {
      try {
        parsedResult = JSON.parse(job.result) as DocumentReviewResult;
      } catch (e) {
        // If parsing fails, treat as plain string
        reviewedContent = job.result;
        view("Full Document Review", reviewedContent, []);
        return;
      }
    } else if (job.result && typeof job.result === "object") {
      parsedResult = job.result as DocumentReviewResult;
    } else {
      reviewedContent =
        "<p>Review results not available or in unexpected format</p>";
      view("Full Document Review", reviewedContent, []);
      return;
    }

    // Extract reviewed content
    reviewedContent =
      parsedResult.reviewed_content || "<p>No reviewed content available</p>";

    // Display the results (no sources for document review)
    view("Full Document Review", reviewedContent, []);
    return;
  } catch (err) {
    errorLog("Error formatting document review results", err);
    reviewedContent = "<p>Error formatting review results</p>";
    view("Full Document Review", reviewedContent, []);
  }
}
