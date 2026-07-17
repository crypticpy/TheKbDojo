import { useState, useCallback } from "react";
import { useToast } from "@chakra-ui/react";
import { callAIApi, callDualImproveApi } from "../utils/api";
import { Editor } from "@tiptap/react";
import { AgentContent, ImprovementVersion, Source } from "../types";
import {
  normalizeAgentContent,
  renderAgentContent,
} from "../utils/agentContent";
import { insertHtmlContent } from "../utils/editorContent";
import {
  processError,
  createErrorToast,
  createBackendConnectionErrorToast,
  ErrorType,
} from "../utils/errorHandling";

interface UseAPIActionsReturn {
  isLoading: boolean;
  error: string | null;
  setError: (error: string | null) => void;
  handleImprove: (selectedText: string, prompt: string) => Promise<any>;
  handleDualImprove: (selectedText: string, prompt: string) => Promise<any>;
  handleResearch: (query: string, contextText?: string) => Promise<any>;
  handleFullDocumentReview: (fullContent: string) => Promise<any>;
  handleAnalyzeLogs: (logText: string, prompt: string) => Promise<any>;
  handleAgentAction: (
    action: string,
    text: string,
    options?: any,
  ) => Promise<any>;
  handleCite: (text: string) => Promise<any>;
  handleParaphrase: (text: string, style: string) => Promise<any>;
  handleFactCheck: (text: string) => Promise<any>;
  handleSummarize: (text: string) => Promise<any>;
}

export const useAPIActions = (
  editorRef: React.RefObject<Editor | null>,
  onSetModalContent: (
    title: string,
    content: AgentContent | string | null,
    sources: Source[],
    improvementVersions?: ImprovementVersion[],
    originalText?: string,
  ) => void,
  startStandardResearchJob: (
    query: string,
    contextText?: string,
  ) => Promise<void>, // Added new parameter
  startDocumentReviewJob: (fullContent: string) => Promise<void>, // Added document review job parameter
  startLogAnalysisJob: (logText: string, prompt: string) => Promise<void>,
): UseAPIActionsReturn => {
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  // Generic API caller with editor validation
  const apiCall = useCallback(
    async (endpoint: string, body: object): Promise<any> => {
      const requiresEditor = ![
        "research",
        "analyzeLog",
        "full-document-review",
        "async-research",
      ].includes(endpoint);

      if (requiresEditor && !editorRef.current) {
        toast({ title: "Editor not ready", status: "warning", duration: 2000 });
        return;
      }

      if (
        endpoint === "full-document-review" &&
        (!editorRef.current || editorRef.current.isEmpty)
      ) {
        toast({
          title: "Editor content is empty",
          description: "Cannot review an empty document.",
          status: "warning",
          duration: 2000,
        });
        return;
      }

      setIsLoading(true);
      setError(null);

      // Set timeout based on endpoint and request type
      const isDeepResearch =
        (endpoint === "research" || endpoint === "async-research") &&
        (body as any).research_type === "deep";
      const timeoutDuration = isDeepResearch ? 480000 : 60000; // 8 min for deep research, 1 min for others

      // Show progress toast for long-running operations
      let progressToastId: string | number | null = null;
      try {
        if (endpoint === "research" || endpoint === "full-document-review") {
          progressToastId = toast({
            title:
              endpoint === "research" ? "Research Progress" : "Review Progress",
            description: "Processing your request...",
            status: "loading",
            duration: null,
            isClosable: false,
            position: "bottom-right",
          });
        }

        // Call the API
        const data = await callAIApi(
          endpoint,
          body,
          timeoutDuration,
          (message) => {
            if (progressToastId) {
              toast.update(progressToastId, {
                description: message,
                duration: null,
              });
            }
          },
        );

        // Handle response based on endpoint
        const currentEditor = editorRef.current;

        if (endpoint === "improve" && data.improved_text && currentEditor) {
          const { from, to } = currentEditor.state.selection;
          const normalized = normalizeAgentContent(data.improved_text);
          const rendered = renderAgentContent(normalized);
          insertHtmlContent(currentEditor, rendered.html, { from, to });
          toast({ title: "Text Improved", status: "success", duration: 2500 });
        } else if (endpoint === "research" && data.research_summary) {
          const researchType = (body as any).research_type || "standard";
          const title =
            researchType === "deep"
              ? "Deep Research Report"
              : "Research Summary";

          // Set content for modal
          const normalizedSummary = normalizeAgentContent(
            data.research_summary,
          );
          const sources: Source[] = Array.isArray(data.sources)
            ? data.sources
            : [];
          onSetModalContent(title, normalizedSummary, sources);
          toast({
            title:
              researchType === "deep"
                ? "Deep Research Complete"
                : "Research Complete",
            status: "success",
            duration: 2500,
          });
        } else if (
          endpoint === "agent-action" &&
          data.result_text &&
          currentEditor
        ) {
          const { from, to } = currentEditor.state.selection;
          const { action } = body as any;
          const normalizedResult = normalizeAgentContent(data.result_text);
          const renderedResult = renderAgentContent(normalizedResult);
          let htmlPayload = renderedResult.html;

          // Agent actions directly modify the main editor, not the modal
          if (action === "generate_faqs" || action === "generate_section") {
            htmlPayload = `<hr/>${htmlPayload}`;
            insertHtmlContent(currentEditor, htmlPayload, {
              from: currentEditor.state.doc.content.size,
            });
          } else if (from === to) {
            insertHtmlContent(currentEditor, htmlPayload, { from });
          } else {
            insertHtmlContent(currentEditor, htmlPayload, { from, to });
          }
          toast({
            title: `Action '${action}' complete`,
            status: "success",
            duration: 2500,
          });
        } else if (
          endpoint === "full-document-review" &&
          data.reviewed_content
        ) {
          const normalizedReview = normalizeAgentContent(data.reviewed_content);
          onSetModalContent(
            "Full Document Review",
            normalizedReview,
            [] as Source[],
          );
          toast({
            title: "Document Review Complete",
            status: "success",
            duration: 2500,
          });
        } else if (
          endpoint === "analyzeLog" &&
          data.analysis &&
          currentEditor
        ) {
          const analysisBlock = `<h2>Log Analysis</h2><p>${data.analysis.replace(
            /\n/g,
            "<br/>",
          )}</p><hr/>`;
          currentEditor
            .chain()
            .focus()
            .insertContentAt(
              currentEditor.state.doc.content.size,
              analysisBlock,
            )
            .run();
          toast({
            title: "Log Analysis Complete",
            status: "success",
            duration: 2500,
          });
        }

        setIsLoading(false);
        return data;
      } catch (err: any) {
        // Process and handle errors using our utility
        const errorResponse = processError(err);
        setError(errorResponse.message);
        toast(createErrorToast(errorResponse));

        setIsLoading(false);
        return null;
      } finally {
        // Ensure we close any sticky progress toast on both success and error paths
        if (progressToastId) {
          toast.close(progressToastId);
        }
      }
    },
    [editorRef, toast, onSetModalContent],
  );

  // Specific API actions
  const handleImprove = useCallback(
    async (selectedText: string, prompt: string): Promise<any> => {
      if (!selectedText) {
        const error = "No text selected";
        toast({ title: error, status: "warning", duration: 3000 });
        throw new Error(error);
      }
      if (!prompt) {
        const error = "Prompt required";
        toast({
          title: error,
          description: "Please enter an instruction.",
          status: "warning",
          duration: 3000,
        });
        throw new Error(error);
      }

      try {
        return await apiCall("improve", {
          selected_text: selectedText,
          prompt,
        });
      } catch (err: any) {
        // Process and handle errors using our utility
        const errorResponse = processError(err);
        setError(errorResponse.message);

        // Special handling for connection errors
        if (errorResponse.type === ErrorType.CONNECTION) {
          toast(createBackendConnectionErrorToast());
        } else {
          toast(createErrorToast(errorResponse));
        }

        throw err; // Re-throw to maintain promise chain
      }
    },
    [apiCall, toast, setError],
  );

  const handleDualImprove = useCallback(
    async (selectedText: string, prompt: string): Promise<any> => {
      if (!selectedText) {
        const error = "No text selected";
        toast({ title: error, status: "warning", duration: 3000 });
        throw new Error(error);
      }
      if (!prompt) {
        const error = "Prompt required";
        toast({
          title: error,
          description: "Please enter an instruction.",
          status: "warning",
          duration: 3000,
        });
        throw new Error(error);
      }

      setIsLoading(true);
      setError(null);

      toast({
        title: "Generating Improvements...",
        description: "Creating multiple versions for your selection",
        status: "info",
        duration: 5000,
        isClosable: true,
      });

      try {
        // Call dual improve API directly instead of using apiCall
        const result = await callDualImproveApi(selectedText, prompt);

        if (result && result.versions && result.versions.length > 0) {
          const normalizedVersions = result.versions.map((version) => ({
            ...version,
            improved_text: normalizeAgentContent(version.improved_text),
          }));
          // Find the first version to use as default content
          const defaultVersion = normalizedVersions[0];

          // Set modal content with all the improvement versions
          onSetModalContent(
            "Choose Improvement Version",
            defaultVersion.improved_text,
            [], // No sources for improvements
            normalizedVersions,
            result.original_text, // Pass original text
          );

          toast({
            title: "Improvements Generated",
            description: `Created ${normalizedVersions.length} different versions`,
            status: "success",
            duration: 2500,
          });
        } else {
          setError("No improvement versions were generated");
          toast({
            title: "Error",
            description: "No improvement versions were generated",
            status: "error",
            duration: 5000,
          });
        }

        setIsLoading(false);
        return result;
      } catch (err: any) {
        // Process error with our utility
        const errorResponse = processError(err);
        setError(errorResponse.message);

        // Special handling for connection errors
        if (errorResponse.type === ErrorType.CONNECTION) {
          toast(createBackendConnectionErrorToast());
        } else {
          toast(createErrorToast(errorResponse));
        }

        setIsLoading(false);
        throw err; // Re-throw to maintain promise chain
      }
    },
    [toast, setIsLoading, setError, onSetModalContent],
  );

  const handleResearch = useCallback(
    async (query: string, contextText: string = ""): Promise<void> => {
      if (!query) {
        const error = "Query required";
        toast({
          title: error,
          description: "Please enter a research query.",
          status: "warning",
          duration: 3000,
        });
        throw new Error(error);
      }

      // Delegate to the function from useResearchJobs
      return await startStandardResearchJob(query, contextText);
    },
    [toast, startStandardResearchJob],
  );

  const handleFullDocumentReview = useCallback(
    async (fullContent: string): Promise<void> => {
      if (!fullContent) {
        const error = "Document is empty";
        toast({
          title: error,
          description: "Cannot review an empty document.",
          status: "warning",
          duration: 3000,
        });
        throw new Error(error);
      }

      // Delegate to the function from useResearchJobs
      return await startDocumentReviewJob(fullContent);
    },
    [toast, startDocumentReviewJob],
  );

  const handleAnalyzeLogs = useCallback(
    async (logText: string, prompt: string): Promise<any> => {
      if (!logText) {
        const error = "No logs to analyze";
        toast({
          title: error,
          description: "Please provide log content.",
          status: "warning",
          duration: 3000,
        });
        throw new Error(error);
      }
      if (!prompt) {
        const error = "Prompt required";
        toast({
          title: error,
          description: "Please enter analysis instructions.",
          status: "warning",
          duration: 3000,
        });
        throw new Error(error);
      }
      return await startLogAnalysisJob(logText, prompt);
    },
    [startLogAnalysisJob, toast],
  );

  const handleAgentAction = useCallback(
    async (action: string, text: string, options: any = {}): Promise<any> => {
      // Validation
      if (
        ["add_note", "add_warning", "format_table", "format_code"].includes(
          action,
        ) &&
        !text.trim()
      ) {
        const error = "No text selected";
        toast({
          title: error,
          description: `Please select text to ${action.replace("_", " ")}.`,
          status: "warning",
          duration: 3000,
        });
        throw new Error(error);
      }

      const actionTitle = action
        .split("_")
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ");

      toast({
        title: actionTitle,
        description: `Performing ${actionTitle}...`,
        status: "info",
        duration: 3000,
      });

      return await apiCall("agent-action", {
        action,
        selected_text: text,
        ...options,
      });
    },
    [apiCall, toast],
  );

  const handleCite = useCallback(
    (text: string) => {
      return handleImprove(
        text,
        "Generate an academic citation for this text in MLA and APA formats, clearly labeled.",
      );
    },
    [handleImprove],
  );

  const handleParaphrase = useCallback(
    (text: string, style: string) => {
      return handleImprove(
        text,
        `Paraphrase this text to make it more ${style}, suitable for a knowledge base article.`,
      );
    },
    [handleImprove],
  );

  const handleFactCheck = useCallback(
    (text: string) => {
      const contextText = editorRef.current?.getText() || "";

      toast({
        title: "Fact Checking",
        description: `Verifying: "${
          text.length > 50 ? text.substring(0, 47) + "..." : text
        }"`,
        status: "info",
        duration: 4000,
        isClosable: true,
      });

      return apiCall("research", {
        query: `Verify the factual accuracy of the following statement, providing corrections and sources if needed: "${text}"`,
        context_text: contextText,
        research_type: "standard",
      });
    },
    [apiCall, editorRef, toast],
  );

  const handleSummarize = useCallback(
    (text: string) => {
      return handleImprove(
        text,
        "Provide a concise summary of this text suitable for the start of a knowledge base article. Focus on the main points and key takeaways.",
      );
    },
    [handleImprove],
  );

  return {
    isLoading,
    error,
    setError,
    handleImprove,
    handleDualImprove,
    handleResearch,
    handleFullDocumentReview,
    handleAnalyzeLogs,
    handleAgentAction,
    handleCite,
    handleParaphrase,
    handleFactCheck,
    handleSummarize,
  };
};
