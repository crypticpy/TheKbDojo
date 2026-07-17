import { ResearchJob, DualImproveResponse } from "../types";
import { handleFetchResponse, processError } from "./errorHandling";

/**
 * Backend server URL
 * In development, the Next.js API routes proxy to the backend,
 * so we use relative paths for most API calls.
 * This value is used only for direct backend calls not proxied through Next.js.
 */
const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_ORIGIN || "http://127.0.0.1:8000";

/**
 * Calls an AI API endpoint with a timeout
 * @param endpoint The API endpoint to call
 * @param body The request body
 * @param timeoutMs Timeout in milliseconds
 * @param progressCallback Optional callback for progress updates
 * @returns The API response
 */
export const callAIApi = async (
  endpoint: string,
  body: object,
  timeoutMs: number = 60000,
  progressCallback?: (message: string) => void,
): Promise<any> => {
  // Simple in-memory cache for idempotent calls
  // Cache only for read-like endpoints (e.g., research, full-document-review, analyzeLog)
  const CACHEABLE = new Set(["research", "full-document-review", "analyzeLog"]);
  const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
  type CacheEntry = { expiresAt: number; data: any };
  // Module-level cache store
  const g = globalThis as unknown as {
    __kb_ai_cache?: Map<string, CacheEntry>;
  };
  if (!g.__kb_ai_cache) g.__kb_ai_cache = new Map<string, CacheEntry>();
  const cache: Map<string, CacheEntry> = g.__kb_ai_cache;

  // Use Next.js API routes
  const apiUrl = `/api/ai/${endpoint}`;
  const cacheKey = `${endpoint}::${JSON.stringify(body)}`;
  if (CACHEABLE.has(endpoint)) {
    const hit = cache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      if (progressCallback) progressCallback("Using cached result...");
      return Promise.resolve(hit.data);
    }
  }

  // Create AbortController for timeout
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    // Notify progress if callback provided
    if (progressCallback) {
      progressCallback("Starting request...");
    }

    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*", // For CORS
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    // Clear the timeout since request completed
    clearTimeout(timeoutId);

    // Use the standardized error handling
    const data = await handleFetchResponse(response);
    if (CACHEABLE.has(endpoint)) {
      cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data });
    }
    return data;
  } catch (err: any) {
    // Clear the timeout to avoid memory leaks
    clearTimeout(timeoutId);

    // Handle AbortError specifically for timeout
    if (err.name === "AbortError") {
      const timeoutError = new Error(
        `Request timed out after ${timeoutMs / 1000} seconds`,
      );
      // Let our error processor handle it - it will categorize it as a TIMEOUT error
      throw processError(timeoutError).originalError;
    }

    // Use our error processor for all other errors
    // This returns the processed error, but we want to keep the original error's stack trace
    // so we throw the original error with possibly updated message
    const processedError = processError(
      err instanceof Error ? err : new Error(String(err)),
    );
    throw processedError.originalError;
  }
};

/**
 * Fetches the status of a research job
 * @param jobId The ID of the job to check
 * @returns The job status
 */
export const fetchResearchJobStatus = async (
  jobId: string,
): Promise<ResearchJob> => {
  try {
    let response;

    // Check if it's a root cause job
    if (jobId.startsWith("rootcause_")) {
      // Use root cause specific endpoint
      response = await fetch(
        `${BACKEND_URL}/api/ai/rootcause/rootcause-status/${jobId}`,
      );
    } else if (jobId.startsWith("kb-it_")) {
      // Use KB-IT specific endpoint
      response = await fetch(`${BACKEND_URL}/api/ai/kb-it/${jobId}`);
    } else {
      // Regular research job
      response = await fetch(`${BACKEND_URL}/api/ai/research-status/${jobId}`);
    }

    // Use standardized error handling
    return await handleFetchResponse(response);
  } catch (err) {
    // Process error before re-throwing
    const processedError = processError(
      err instanceof Error ? err : new Error(String(err)),
    );
    throw processedError.originalError;
  }
};

/**
 * Cancels a running job of any kind.
 * @param jobId The ID of the job to cancel
 * @returns The terminal job status from the backend
 */
export const cancelResearchJob = async (
  jobId: string,
): Promise<{ job_id: string; status: string }> => {
  try {
    const response = await fetch(
      `${BACKEND_URL}/api/ai/jobs/${jobId}/cancel`,
      { method: "POST" },
    );
    return await handleFetchResponse(response);
  } catch (err) {
    const processedError = processError(
      err instanceof Error ? err : new Error(String(err)),
    );
    throw processedError.originalError;
  }
};

/**
 * Calls the generic agent action endpoint.
 * @param action The specific action to perform.
 * @param payload Additional data required for the action (selected_text, prompt, etc.).
 * @returns The result text from the agent action.
 */
export const callAgentAction = async (
  action:
    | "add_note"
    | "add_warning"
    | "add_notice"
    | "format_table"
    | "format_code"
    | "generate_code"
    | "research"
    | "generate_faqs"
    | "generate_section",
  payload: {
    selected_text?: string;
    prompt?: string;
    full_content?: string;
    language_hint?: string;
  },
): Promise<{ result_text: string }> => {
  // Construct the body ensuring all potential fields are included
  const body = {
    action,
    selected_text: payload.selected_text,
    prompt: payload.prompt,
    full_content: payload.full_content,
    language_hint: payload.language_hint,
  };
  // Use the generic callAIApi helper
  return callAIApi("agent-action", body);
};

/**
 * Uploads an image file to the backend.
 * @param file The image file to upload.
 * @returns An object containing the URL of the uploaded image, or null on failure.
 */
export const uploadImage = async (
  file: File,
): Promise<{ url: string } | null> => {
  const formData = new FormData();
  formData.append("file", file); // 'file' should match the backend expected field name

  const apiUrl = `${BACKEND_URL}/api/ai/upload-image`; // Direct call to backend endpoint

  try {
    const response = await fetch(apiUrl, {
      method: "POST",
      body: formData,
      // Note: Don't set Content-Type header for FormData, browser does it correctly
    });

    // Use standardized error handling
    const result = await handleFetchResponse(response);

    if (result && result.url) {
      return { url: result.url };
    } else {
      // Throw a validation error
      throw new Error("API did not return a valid URL for the uploaded image.");
    }
  } catch (err: any) {
    // Process error but still return null as interface requires
    const processedError = processError(
      err instanceof Error ? err : new Error(String(err)),
    );
    console.error(`Image upload failed: ${processedError.description}`);
    return null;
  }
};

/**
 * Starts a deep research job
 * @param query The research query
 * @param contextText Additional context for the research
 * @returns The job ID and status
 */
export const startAsyncResearch = async (
  query: string,
  contextText: string,
): Promise<{ job_id: string; status: string }> => {
  try {
    const response = await fetch(`/api/ai/async-research`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query,
        context_text: contextText,
        research_type: "deep",
      }),
    });

    // Use standardized error handling
    return await handleFetchResponse(response);
  } catch (err) {
    // Process error before re-throwing
    const processedError = processError(
      err instanceof Error ? err : new Error(String(err)),
    );
    throw processedError.originalError;
  }
};

// Cache management helper
export const clearAICache = () => {
  // @ts-ignore
  if (globalThis.__kb_ai_cache) {
    // @ts-ignore
    globalThis.__kb_ai_cache.clear();
  }
};

/**
 * Starts a standard research job
 * @param query The research query
 * @param contextText Additional context for the research
 * @returns The job ID, status, query, and creation timestamp
 */
export const initiateStandardResearchApi = async (
  query: string,
  contextText: string,
): Promise<{ job_id: string; status: string }> => {
  try {
    // Use the async-research endpoint for standard research to get status updates
    const response = await fetch(`/api/ai/async-research`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query,
        context_text: contextText,
        research_type: "standard", // Standard research type
      }),
    });

    // Use standardized error handling for HTTP errors
    return await handleFetchResponse(response);
  } catch (err) {
    // Process error before re-throwing
    const processedError = processError(
      err instanceof Error ? err : new Error(String(err)),
    );
    throw processedError.originalError;
  }
};

/**
 * Starts a log analysis job
 * @param logText The raw logs to analyze
 * @param prompt Additional instructions for the analysis agent
 * @returns The job ID and status
 */
export const startLogAnalysisJob = async (
  logText: string,
  prompt: string,
): Promise<{ job_id: string; status: string }> => {
  try {
    const response = await fetch(`/api/ai/async-log-analysis`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        log_text: logText,
        prompt,
      }),
    });

    return await handleFetchResponse(response);
  } catch (err) {
    const processedError = processError(
      err instanceof Error ? err : new Error(String(err)),
    );
    throw processedError.originalError;
  }
};

/**
 * Starts a root cause analysis job
 * @param issueDescription Description of the issue to analyze
 * @param editorContent Current content of the KB editor
 * @param contextText Additional context about the system or environment
 * @returns The job ID and status
 */
export const startRootCauseAnalysis = async (
  issueDescription: string,
  editorContent: string,
  contextText?: string,
): Promise<{ job_id: string; status: string }> => {
  try {
    // Use direct backend URL to avoid Next.js routing issues
    const response = await fetch(
      `${BACKEND_URL}/api/ai/rootcause/rootcause-analyze`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          issue_description: issueDescription,
          editor_content: editorContent,
          context_text: contextText,
          analysis_type: "deep",
        }),
      },
    );

    // Use standardized error handling
    return await handleFetchResponse(response);
  } catch (err) {
    // Process error before re-throwing
    const processedError = processError(
      err instanceof Error ? err : new Error(String(err)),
    );
    throw processedError.originalError;
  }
};

/**
 * Calls the dual-improve API endpoint to get two different improvement versions
 * @param selectedText The text to improve
 * @param prompt The instruction for improvement
 * @returns A promise resolving to the DualImproveResponse
 */
export const callDualImproveApi = async (
  selectedText: string,
  prompt: string,
): Promise<DualImproveResponse> => {
  // Use the generic callAIApi helper with a longer timeout for improved reliability
  return await callAIApi(
    "dual-improve",
    {
      selected_text: selectedText,
      prompt,
    },
    90000,
  ); // 90-second timeout for dual improvements
};

/**
 * Starts a KB-IT job to create a ServiceNow KCS format KB article
 * @param content The content to transform into a KB article
 * @returns The job ID and status
 */
export const startKBIT = async (
  content: string,
): Promise<{ job_id: string; status: string }> => {
  try {
    const response = await fetch(`${BACKEND_URL}/api/ai/kb-it`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: content,
      }),
    });

    // Use standardized error handling
    return await handleFetchResponse(response);
  } catch (err) {
    // Process error before re-throwing
    const processedError = processError(
      err instanceof Error ? err : new Error(String(err)),
    );
    throw processedError.originalError;
  }
};

/**
 * Starts an async improve job
 * @param selectedText The text to improve
 * @param prompt The instruction for improvement
 * @returns The job ID and status
 */
export const startAsyncImprove = async (
  selectedText: string,
  prompt: string,
): Promise<{ job_id: string; status: string }> => {
  try {
    const response = await fetch("/api/ai/async-improve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ selected_text: selectedText, prompt }),
    });

    // Use standardized error handling
    return await handleFetchResponse(response);
  } catch (err) {
    // Process error before re-throwing
    const processedError = processError(
      err instanceof Error ? err : new Error(String(err)),
    );
    throw processedError.originalError;
  }
};

/**
 * Starts an async dual improve job
 * @param selectedText The text to improve
 * @param prompt The instruction for improvement
 * @returns The job ID and status
 */
export const startAsyncDualImprove = async (
  selectedText: string,
  prompt: string,
): Promise<{ job_id: string; status: string }> => {
  try {
    const response = await fetch("/api/ai/async-dual-improve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ selected_text: selectedText, prompt }),
    });

    // Use standardized error handling
    return await handleFetchResponse(response);
  } catch (err) {
    // Process error before re-throwing
    const processedError = processError(
      err instanceof Error ? err : new Error(String(err)),
    );
    throw processedError.originalError;
  }
};
