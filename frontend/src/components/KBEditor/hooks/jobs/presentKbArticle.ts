// frontend/src/components/KBEditor/hooks/jobs/presentKbArticle.ts
// Legacy KB-IT presentation: formats the generated ServiceNow KCS
// article (HTML string, or the older sectioned-object shape).

import { Source } from "../../types";
import { debugLog, errorLog } from "../../utils/debug";
import type { UIManagedJob, ViewResultsHandler } from "./types";

export function presentKbArticle(
  job: UIManagedJob,
  view: ViewResultsHandler,
): void {
  debugLog("Processing KB-IT results");
  let kbArticleHtml = "";
  try {
    // Define type for KB article
    interface KBArticle {
      short_description?: string;
      text?: string;
      symptoms?: string;
      cause?: string;
      resolution?: string;
      additional_comments?: string;
      keywords?: string;
    }

    interface KBITResult {
      kb_article?: KBArticle;
      sources?: Array<{
        title?: string;
        url?: string;
        vendor?: boolean;
      }>;
    }

    // Parse the result if it's a string
    let parsedResult: KBITResult = {};
    if (typeof job.result === "string") {
      try {
        parsedResult = JSON.parse(job.result) as KBITResult;
      } catch (e) {
        // If parsing fails, treat as plain string
        kbArticleHtml = `<div>${job.result}</div>`;
        const sources: Source[] = [];
        view("ServiceNow KB Article", kbArticleHtml, sources);
        return;
      }
    } else if (job.result && typeof job.result === "object") {
      parsedResult = job.result as KBITResult;
    } else {
      kbArticleHtml =
        "<p>KB article data not available or in unexpected format</p>";
      const sources: Source[] = [];
      view("ServiceNow KB Article", kbArticleHtml, sources);
      return;
    }

    const kbArticle = parsedResult.kb_article;
    if (kbArticle) {
      // The KB article is returned as an HTML string from the agent
      if (typeof kbArticle === "string") {
        kbArticleHtml = `<div class="kb-it-article">${kbArticle}</div>`;
      } else if (typeof kbArticle === "object") {
        // Handle legacy object format if needed
        kbArticleHtml = `<div class="kb-it-article">
          <h2>${kbArticle.short_description || "KB Article"}</h2>
          ${kbArticle.text || ""}
          ${kbArticle.symptoms ? `<h3>Symptoms</h3><div class="kb-symptoms">${kbArticle.symptoms}</div>` : ""}
          ${kbArticle.cause ? `<h3>Cause</h3><div class="kb-cause">${kbArticle.cause}</div>` : ""}
          ${kbArticle.resolution ? `<h3>Resolution</h3><div class="kb-resolution">${kbArticle.resolution}</div>` : ""}
          ${kbArticle.additional_comments ? `<h3>Additional Information</h3><div class="kb-additional">${kbArticle.additional_comments}</div>` : ""}
          ${kbArticle.keywords ? `<div class="kb-keywords"><strong>Keywords:</strong> ${kbArticle.keywords}</div>` : ""}
        </div>`;
      } else {
        kbArticleHtml = "<p>KB article format not recognized</p>";
      }
    } else {
      kbArticleHtml = "<p>KB article content is empty</p>";
    }

    // Type-safe sources extraction
    const sources: Source[] = Array.isArray(parsedResult.sources)
      ? parsedResult.sources
          .filter((s) => s && (s.title || s.url))
          .map((s) => ({
            title: s.title || "Unnamed Source",
            url: s.url || "#",
            is_vendor: s.vendor || false,
          }))
      : [];

    view("ServiceNow KB Article", kbArticleHtml, sources);
    return;
  } catch (err) {
    errorLog("Error formatting KB article", err);
    kbArticleHtml = "<p>Error formatting KB article</p>";
    const sources: Source[] = [];
    view("ServiceNow KB Article", kbArticleHtml, sources);
  }
}
