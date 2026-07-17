// frontend/src/components/KBEditor/hooks/jobs/presentRootCause.ts
// Legacy root-cause presentation: parses the pre-normalized result
// shape ({analysis_summary, possible_causes, solution_steps, sources})
// into the combined analysis HTML block.

import { Source } from "../../types";
import { debugLog, errorLog } from "../../utils/debug";
import type { UIManagedJob, ViewResultsHandler } from "./types";

// helper – turn ```mermaid …``` ➜ <pre class="mermaid"> and generic ```code``` ➜ <pre><code>
const normalizeFencedBlocks = (txt: string): string =>
  txt
    .replace(/```mermaid[\s\S]*?```/g, (m) => {
      const inner = m.replace(/```mermaid|```/g, "").trim();
      return `<pre class="mermaid">${inner}</pre>`;
    })
    .replace(
      /```[a-zA-Z0-9]*\s*([\s\S]*?)```/g,
      (_m, code) => `<pre><code>${code}</code></pre>`,
    );

// Helper to extract/clean the root cause analysis summary block
const extractAnalysisSummary = (txt: string): string => {
  if (!txt) {
    return "";
  }
  // Remove "RootCauseAnalysisResponse" or similar noise headers
  let cleaned = txt.replace(/^#+\s*RootCauseAnalysisResponse\s*/im, "");
  // Extract html block if present
  const htmlBlock = cleaned.match(/```html\s*([\s\S]*?)```/i);
  if (htmlBlock) {
    cleaned = htmlBlock[1].trim();
  } else {
    // Remove other triple-tick wrappers just in case
    cleaned = cleaned.replace(/```[a-zA-Z0-9]*\s*([\s\S]*?)```/g, "$1").trim();
  }

  cleaned = cleaned.trim();
  if (cleaned.startsWith("{")) {
    try {
      const parsed = JSON.parse(cleaned);
      if (typeof parsed === "string") {
        cleaned = parsed;
      } else if (parsed.analysis_summary) {
        cleaned = String(parsed.analysis_summary);
      } else if (parsed.summary) {
        cleaned = String(parsed.summary);
      } else {
        cleaned = JSON.stringify(parsed);
      }
    } catch {
      cleaned = cleaned.replace(/^\{+|\}+$/g, "");
    }
  } else {
    cleaned = cleaned.replace(/^\{+|\}+$/g, "");
  }

  // Remove repeated Markdown headings at the summary head
  cleaned = cleaned.replace(/^#+\s*Analysis Summary\s*/im, "").trim();
  // Remove any initial repeated headings (e.g., "Root Causes", "Solution Steps") from summary only
  cleaned = cleaned.replace(/^#+\s*(Root Causes|Solution Steps)\s*/gim, "");
  return normalizeFencedBlocks(cleaned);
};

export function presentRootCause(
  job: UIManagedJob,
  view: ViewResultsHandler,
): void {
  debugLog("Processing root cause analysis results");
  let summaryHtml = "",
    causesHtml = "",
    solutionHtml = "";
  try {
    // Define a more specific type for the result
    interface RootCauseResult {
      analysis_summary?: string | object;
      possible_causes?: string[];
      solution_steps?: string | object;
      sources?: Array<{ title?: string; url?: string }>;
    }

    // Safely parse the result if it's a string
    let usedResult: RootCauseResult = {};
    if (typeof job.result === "string") {
      try {
        usedResult = JSON.parse(job.result) as RootCauseResult;
      } catch (e) {
        // If parsing fails, treat the whole job.result as a string
        summaryHtml = `<div>${job.result}</div>`;
        // Early return since we've handled this case
        const rootCauseContent = `<div class="root-cause-analysis"><h2>Root Cause Analysis</h2>${summaryHtml}</div>`;
        const sources: Source[] = [];
        view("Root Cause Analysis Results", rootCauseContent, sources);
        return;
      }
    } else if (job.result && typeof job.result === "object") {
      // If it's already an object, use it directly
      usedResult = job.result as RootCauseResult;
    } else {
      // Handle case where result is null, undefined, or another type
      summaryHtml =
        "<p>Analysis summary not available or in unexpected format.</p>";
      const rootCauseContent = `<div class="root-cause-analysis"><h2>Root Cause Analysis</h2>${summaryHtml}</div>`;
      const sources: Source[] = [];
      view("Root Cause Analysis Results", rootCauseContent, sources);
      return;
    }

    // Process analysis summary if it exists
    if (usedResult.analysis_summary) {
      const analysisSummary = usedResult.analysis_summary;
      summaryHtml = extractAnalysisSummary(
        typeof analysisSummary === "string"
          ? analysisSummary
          : JSON.stringify(analysisSummary),
      );
    }

    // Process possible causes if they exist
    if (usedResult.possible_causes && Array.isArray(usedResult.possible_causes)) {
      causesHtml = `<h3>Root Causes Identified</h3><ol>${usedResult.possible_causes
        .map((cause) => `<li>${cause}</li>`)
        .join("")}</ol>`;
    }

    // Process solution steps if they exist
    if (usedResult.solution_steps) {
      const stepsData = usedResult.solution_steps;
      solutionHtml = `<h3>Solution Steps</h3><div>${
        typeof stepsData === "string" ? stepsData : JSON.stringify(stepsData)
      }</div>`;
      solutionHtml = solutionHtml
        .replace(/```mermaid([\s\S]*?)```/g, '<pre class="mermaid">$1</pre>')
        .replace(/```([\s\S]*?)```/g, "<pre>$1</pre>");
    }
  } catch (err) {
    errorLog("Error extracting rootcause content", err);
    summaryHtml = "<p>Error extracting analysis summary</p>";
  }
  const rootCauseContent = `<div class="root-cause-analysis"><h2>Root Cause Analysis</h2>${summaryHtml}${causesHtml}${solutionHtml}</div>`;
  const sources: Source[] =
    (job.result as any)?.sources
      ?.filter((s: any) => s && (s.title || s.url))
      .map((s: any) => ({
        title: s.title || "Unnamed Source",
        url: s.url || "#",
      })) || [];
  view("Root Cause Analysis Results", rootCauseContent, sources);
}
