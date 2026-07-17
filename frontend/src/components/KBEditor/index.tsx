"use client";

import React, {
  useState,
  useRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
} from "react";
import {
  Box,
  VStack,
  Tooltip,
  useToast,
  useColorModeValue,
} from "@chakra-ui/react";
import { Editor } from "@tiptap/react";
import TiptapEditorWithToolbar from "../Editor"; // Use our Editor component that has context-aware toolbar
import TiptapToolbar from "../toolbar/TiptapToolbar";
import AIPanel from "./components/AIPanel";
import ResultsModal from "./components/ResultsModal";
import LogAnalysisModal from "./components/LogAnalysisModal";
import HelpModal from "./components/HelpModal";
import {
  ResearchJobsPanel,
  ResearchNotificationBadge,
} from "./components/ResearchJobs";
import { useModalEditor } from "./hooks/useModalEditor";
import { useResearchJobs } from "./hooks/useResearchJobs";
import { useAPIActions } from "./hooks/useAPIActions";
import {
  AgentContent,
  ImprovementVersion,
  KBEditorProps,
  ResearchJob,
  Source,
} from "./types";
import { debugLog, errorLog } from "./utils/debug";
import { clearAICache } from "./utils/api";
import IncidentInputModal from "../incident/IncidentInputModal";
import IncidentPanel from "../incident/IncidentPanel";
import { useIncidentOperations } from "../incident/hooks/useIncidentOperations";
import { IncidentData } from "../incident/types";
import { normalizeAgentContent } from "./utils/agentContent";

const KBEditor = React.forwardRef<Editor | null, KBEditorProps>(
  function KBEditor(
    {
      isAmbient = false,
      showHelp = false,
      onHelpClose,
      onSetSnippetsOpen,
      onSetShortcutsOpen,
      onSetSettingsOpen,
    }: KBEditorProps,
    ref: React.ForwardedRef<Editor | null>,
  ) {
    // Core state
    const [userPrompt, setUserPrompt] = useState<string>("");
    const [selectedText, setSelectedText] = useState<string>("");
    const [showAiPanel, setShowAiPanel] = useState<boolean>(true);
    const [isIncidentMode, setIsIncidentMode] = useState<boolean>(false);
    const [incidentModalOpen, setIncidentModalOpen] = useState<boolean>(false);
    const [incidentData, setIncidentData] = useState<IncidentData | null>(null);
    const [isLogModalOpen, setIsLogModalOpen] = useState<boolean>(false);
    const editorRef = useRef<Editor | null>(null);
    useImperativeHandle<Editor | null, Editor | null>(
      ref,
      () => editorRef.current,
    );
    const toast = useToast();

    // Set up modal editor
    const {
      modalEditor,
      modalTitle,
      setModalTitle,
      modalContent,
      setModalContent,
      modalSources,
      setModalSources,
      reviewedContent,
      setReviewedContent,
      includeSourcesInInsertion,
      setIncludeSourcesInInsertion,
      isModalOpen,
      onModalOpen,
      onModalClose,
      // New improvement versions properties
      improvementVersions,
      setImprovementVersions,
      selectedVersionId,
      setSelectedVersionId,
      originalText,
      setOriginalText,
      handleVersionSelect,
    } = useModalEditor();

    // Set modal content callback
    const handleSetModalContent = useCallback(
      (
        title: string,
        content: AgentContent | string | null,
        sources: Source[] = [],
        improvementVersions?: ImprovementVersion[],
        originalText?: string,
      ) => {
        setModalTitle(title);
        setModalContent(content);
        setModalSources(sources || []);
        setReviewedContent(title === "Full Document Review" ? content : null);

        // Handle improvement versions if provided
        if (improvementVersions && improvementVersions.length > 0) {
          setImprovementVersions(improvementVersions);
          setSelectedVersionId(improvementVersions[0].version_id);
          setOriginalText(originalText || "");
        } else {
          // Reset improvement versions state when not used
          setImprovementVersions([]);
          setSelectedVersionId("");
          setOriginalText("");
        }

        onModalOpen();
      },
      [
        setModalTitle,
        setModalContent,
        setModalSources,
        setReviewedContent,
        setImprovementVersions,
        setSelectedVersionId,
        setOriginalText,
        onModalOpen,
      ],
    );

    // Create a wrapper for handleSetModalContent to handle improvement data
    const handleResearchJobModalContent = useCallback(
      (
        title: string,
        content: AgentContent | string | null,
        sources: Source[],
      ) => {
        if (typeof content === "string") {
          try {
            const parsed = JSON.parse(content);
            if (
              parsed &&
              parsed.__isImprovement &&
              Array.isArray(parsed.versions)
            ) {
              const normalizedVersions: ImprovementVersion[] =
                parsed.versions.map((version: ImprovementVersion) => ({
                  ...version,
                  improved_text: normalizeAgentContent(version.improved_text),
                }));

              const initialContent =
                normalizedVersions[0]?.improved_text ?? null;
              handleSetModalContent(
                title,
                initialContent,
                sources,
                normalizedVersions,
                parsed.originalText || "",
              );
              return;
            }
          } catch (error) {
            debugLog("Modal content is not improvement JSON", error);
          }
        }

        handleSetModalContent(title, content, sources);
      },
      [handleSetModalContent],
    );

    // Setup research jobs first so we can access startStandardResearch
    const {
      researchJobs,
      activeJobs,
      completedJobs,
      failedJobs,
      isJobsPanelOpen,
      onJobsPanelOpen,
      onJobsPanelClose,
      startResearch,
      startRootCause,
      startLogAnalysis,
      startKBIT,
      startStandardResearch, // Get startStandardResearch function
      startDocumentReview, // Get startDocumentReview function
      startImprove, // Get startImprove function
      viewJobResults,
      clearJobTracking,
      cancelJob,
      submitting,
    } = useResearchJobs(handleResearchJobModalContent);

    // Set up API actions with startStandardResearch and startDocumentReview
    const {
      isLoading,
      error,
      setError,
      handleImprove,
      handleDualImprove,
      handleResearch,
      handleFullDocumentReview,
      handleAnalyzeLogs,
      handleAgentAction,
    } = useAPIActions(
      editorRef,
      handleSetModalContent,
      startStandardResearch,
      startDocumentReview,
      startLogAnalysis,
    );

    // Research jobs are already set up above

    // Handlers for the AI Panel buttons
    const onResearch = useCallback(() => {
      if (!userPrompt) {
        toast({
          title: "Query required",
          description: "Please enter a research query.",
          status: "warning",
          duration: 3000,
        });
        return;
      }
      const currentContent = editorRef.current?.getText() || "";
      handleResearch(userPrompt, currentContent).catch((error) => {
        debugLog("Research action failed", error);
      });
    }, [userPrompt, editorRef, handleResearch, toast]);

    const onFullDocumentReview = useCallback(() => {
      if (!editorRef.current) {
        toast({ title: "Editor not ready", status: "warning", duration: 2000 });
        return;
      }
      const fullContent = editorRef.current.getHTML();
      handleFullDocumentReview(fullContent).catch((error) => {
        debugLog("Full document review failed", error);
      });
    }, [editorRef, handleFullDocumentReview, toast]);

    // Handle deep research
    const handleDeepResearch = useCallback(
      (text: string) => {
        if (!text.trim()) {
          toast({
            title: "No text selected",
            description: "Please select text to research.",
            status: "warning",
            duration: 3000,
          });
          return;
        }

        // Set the prompt to the selected text
        setUserPrompt(text);
        // Start the research
        const contextText = editorRef.current?.getHTML() || "";
        startResearch(text, contextText);
      },
      [setUserPrompt, startResearch, editorRef, toast],
    );

    const { analysis, analyzeIncident } = useIncidentOperations();
    const defaultLogPrompt = useMemo(
      () =>
        userPrompt
          ? userPrompt
          : "Identify critical errors, summarize impact, and provide remediation steps or escalation recommendations.",
      [userPrompt],
    );
    const openLogAnalysisModal = useCallback(() => {
      setIsLogModalOpen(true);
    }, []);
    const closeLogAnalysisModal = useCallback(() => {
      if (!isLoading) {
        setIsLogModalOpen(false);
      }
    }, [isLoading]);
    const handleLogAnalysisSubmit = useCallback(
      async ({
        logText,
        prompt,
        fileName,
      }: {
        logText: string;
        prompt: string;
        fileName?: string;
      }) => {
        try {
          await handleAnalyzeLogs(logText, prompt);
          toast({
            title: "Log analysis started",
            description: fileName
              ? `Processing ${fileName}`
              : "Processing uploaded logs",
            status: "info",
            duration: 3000,
          });
          setIsLogModalOpen(false);
        } catch (error) {
          debugLog("Log analysis submission failed", error);
          toast({
            title: "Unable to start log analysis",
            description: error instanceof Error ? error.message : String(error),
            status: "error",
            duration: 4000,
          });
          throw error;
        }
      },
      [handleAnalyzeLogs, toast],
    );
    const onAnalyzeLogs = useCallback(() => {
      openLogAnalysisModal();
    }, [openLogAnalysisModal]);
    const toggleIncidentMode = useCallback(() => {
      if (!isIncidentMode) {
        setIncidentModalOpen(true);
      } else {
        setIsIncidentMode(false);
        setIncidentData(null);
      }
    }, [isIncidentMode]);
    const handleIncidentLoaded = (incident: IncidentData) => {
      setIncidentData(incident);
      setIsIncidentMode(true);
      analyzeIncident(incident);
    };

    // Store the last non-empty selection
    const lastSelectedTextRef = useRef<string>("");

    // Editor update handler
    const handleEditorUpdate = useCallback((editor: Editor) => {
      if (!editor || !editor.state) {
        console.log("Editor or state missing in handleEditorUpdate");
        return;
      }

      try {
        // Extract selection information
        const { from, to, empty } = editor.state.selection;

        // Only process if we have a valid editor state and selection
        if (editor.isEditable) {
          // Only update if we have a valid selection
          if (!empty && from !== to) {
            const text = editor.state.doc.textBetween(from, to, " ");

            // Debug log to verify selections are detected
            debugLog("Selection detected", {
              text,
              from,
              to,
              empty,
              textLength: text.length,
              hasContent: !!text.trim(),
            });

            // Only update state if we have actual text
            if (text && text.trim()) {
              // Save to our state and to ref for persistence
              setSelectedText(text);
              lastSelectedTextRef.current = text;
              return;
            }
          }

          // Keep the previous selection only while focus is elsewhere —
          // this allows clicking into the prompt field without losing it.
          // A genuine empty selection inside the focused editor clears it.
          if (lastSelectedTextRef.current && !editor.isFocused) {
            debugLog(
              "Maintaining previous selection",
              lastSelectedTextRef.current.length,
            );
            return;
          }

          // Clear selection if empty or invalid
          debugLog("Empty selection detected");
          setSelectedText("");
          lastSelectedTextRef.current = "";
        } else {
          debugLog("Editor not editable");
        }
      } catch (error) {
        errorLog("Error in handleEditorUpdate", error);
        // Don't update selection state if there was an error
      }
    }, []);

    // Character count colors
    const charCountBg = useColorModeValue(
      isAmbient ? "rgba(74, 85, 104, 0.8)" : "gray.600",
      isAmbient ? "rgba(226, 232, 240, 0.8)" : "gray.300",
    );
    const charCountColor = useColorModeValue("white", "black");

    // Keyboard shortcuts
    useEffect(() => {
      const handler = (e: KeyboardEvent) => {
        const mod = e.metaKey || e.ctrlKey;
        if (mod && e.shiftKey) {
          switch (e.key.toLowerCase()) {
            case "i": // Toggle incident
              e.preventDefault();
              toggleIncidentMode();
              break;
            case "r": // Research selection
              e.preventDefault();
              if (selectedText)
                handleResearch(
                  selectedText,
                  editorRef.current?.getText() || "",
                );
              break;
            case "t": // Troubleshoot
              e.preventDefault();
              startResearch(
                "Troubleshoot the following issue and provide a comprehensive solution guide:",
                editorRef.current?.getText() || "",
              );
              break;
            case "c": // Root cause
              e.preventDefault();
              startRootCause(
                "Issue from document",
                editorRef.current?.getText() || "",
              );
              break;
            case "k": // KB-IT
              e.preventDefault();
              startKBIT(editorRef.current?.getHTML() || "");
              break;
            case "s": // Snippets
              e.preventDefault();
              onSetSnippetsOpen?.(true);
              break;
            default:
              break;
          }
        }
        if (!mod && !e.shiftKey && e.key === "?") {
          e.preventDefault();
          onSetShortcutsOpen?.(true);
        }
      };
      document.addEventListener("keydown", handler);
      return () => document.removeEventListener("keydown", handler);
    }, [
      selectedText,
      handleResearch,
      startResearch,
      startRootCause,
      startKBIT,
      toggleIncidentMode,
      onSetSnippetsOpen,
      onSetShortcutsOpen,
    ]);

    // Add event listeners for all buttons
    useEffect(() => {
      // Handle troubleshooting button
      const handleTroubleshootEvent = () => {
        if (!editorRef.current) {
          toast({
            title: "Editor not ready",
            status: "warning",
            duration: 2000,
          });
          return;
        }

        // Get the full content from the editor
        const fullContent = editorRef.current.getHTML();

        if (!fullContent.trim()) {
          toast({
            title: "No content to troubleshoot",
            description:
              "Please add some content describing the issue before troubleshooting.",
            status: "warning",
            duration: 3000,
          });
          return;
        }

        // Show notification
        toast({
          title: "Starting Troubleshooting",
          description: "Analyzing your issue and searching for solutions...",
          status: "info",
          duration: 4000,
          isClosable: true,
        });

        // Use the existing deep research mechanism with a specific troubleshooting prompt
        const troubleshootingQuery =
          "Troubleshoot the following issue and provide a comprehensive solution guide:";
        startResearch(troubleshootingQuery, fullContent);
      };

      // Handle root cause button
      const handleRootCauseEvent = () => {
        if (!editorRef.current) {
          toast({
            title: "Editor not ready",
            status: "warning",
            duration: 2000,
          });
          return;
        }

        // Get the full content from the editor
        const fullContent = editorRef.current.getHTML();

        if (!fullContent.trim()) {
          toast({
            title: "No content to analyze",
            description:
              "Please add some content describing the issue before performing root cause analysis.",
            status: "warning",
            duration: 3000,
          });
          return;
        }

        // Show notification
        toast({
          title: "Starting Forensic Root Cause Analysis",
          description:
            "Performing technical investigation to identify, validate, and visualize the exact root causes...",
          status: "info",
          duration: 4000,
          isClosable: true,
        });

        // Extract a short issue description from the content for the API
        const issueDescription =
          "Issue from document: " +
          (fullContent.length > 300
            ? fullContent.slice(0, 300) + "..."
            : fullContent);

        // Start a proper root cause analysis using our dedicated endpoint
        startRootCause(issueDescription, fullContent);
      };

      // Handle KB-IT button
      const handleKBITEvent = () => {
        if (!editorRef.current) {
          toast({
            title: "Editor not ready",
            status: "warning",
            duration: 2000,
          });
          return;
        }

        // Get the full content from the editor
        const fullContent = editorRef.current.getHTML();

        if (!fullContent.trim()) {
          toast({
            title: "No content to generate KB article",
            description:
              "Please add some content before generating a KB article.",
            status: "warning",
            duration: 3000,
          });
          return;
        }

        // Show notification
        toast({
          title: "Starting KB-IT Article Generation",
          description:
            "Creating ServiceNow KCS format article with research-backed sources...",
          status: "info",
          duration: 4000,
          isClosable: true,
        });

        // Start KB-IT generation
        startKBIT(fullContent);
      };

      // Add all event listeners
      document.addEventListener("troubleshoot", handleTroubleshootEvent);
      document.addEventListener("rootcause", handleRootCauseEvent);
      document.addEventListener("kbit", handleKBITEvent);
      document.addEventListener("kb_show_shortcuts", () =>
        onSetShortcutsOpen?.(true),
      );
      document.addEventListener("kb_open_settings", () =>
        onSetSettingsOpen?.(true),
      );

      // Clean up all event listeners
      return () => {
        document.removeEventListener("troubleshoot", handleTroubleshootEvent);
        document.removeEventListener("rootcause", handleRootCauseEvent);
        document.removeEventListener("kbit", handleKBITEvent);
        document.removeEventListener("kb_show_shortcuts", () =>
          onSetShortcutsOpen?.(true),
        );
        document.removeEventListener("kb_open_settings", () =>
          onSetSettingsOpen?.(true),
        );
      };
    }, [
      startResearch,
      startRootCause,
      startKBIT,
      toast,
      onSetShortcutsOpen,
      onSetSettingsOpen,
    ]);

    return (
      <VStack spacing={0} align="stretch">
        {/* AI Input Panel */}
        <AIPanel
          userPrompt={userPrompt}
          setUserPrompt={setUserPrompt}
          isLoading={isLoading}
          error={error}
          setError={setError}
          showAiPanel={showAiPanel}
          setShowAiPanel={setShowAiPanel}
          editorRef={editorRef}
          isAmbient={isAmbient}
          onResearch={onResearch}
          onFullDocumentReview={onFullDocumentReview}
          onAnalyzeLogs={onAnalyzeLogs}
          submitting={submitting}
          isIncidentMode={isIncidentMode}
          toggleIncidentMode={toggleIncidentMode}
        />

        {/* Tiptap Toolbar */}
        <TiptapToolbar editor={editorRef.current} isAmbient={isAmbient} />

        {/* Editor Area */}
        <Box flex={1} minWidth={0} p={4} position="relative">
          {isIncidentMode && incidentData ? (
            <IncidentPanel
              incident={incidentData}
              analysis={analysis}
              onResearch={(q, ctx) => handleResearch(q, ctx)}
              onDeepResearch={(q, ctx) => startResearch(q, ctx)}
              onTroubleshoot={(ctx) =>
                startResearch(
                  "Troubleshoot the following issue and provide a comprehensive solution guide:",
                  ctx,
                )
              }
              onRootCause={(issue, ctx) => startRootCause(issue, ctx)}
              onCreateKB={(ctx) => startKBIT(ctx)}
            />
          ) : (
            // Tiptap Editor Component with Context-Aware Toolbar
            <TiptapEditorWithToolbar
              editorRef={editorRef}
              onUpdate={handleEditorUpdate}
              key="main-editor"
              // Pass toolbar props
              onResearch={(text) =>
                handleResearch(text, editorRef.current?.getText() || "")
              }
              onDeepResearch={handleDeepResearch}
              onAgentAction={handleAgentAction}
              onImprove={(text, prompt) => startImprove(text, prompt)}
              setUserPrompt={setUserPrompt}
              isAmbient={isAmbient}
            />
          )}

          {selectedText && !isLoading && (
            <Tooltip
              label={`Selected ${selectedText.length} characters`}
              placement="top-end"
            >
              <Box
                position="absolute"
                bottom="20px"
                right="20px"
                bg={charCountBg}
                color={charCountColor}
                px={3}
                py={1}
                borderRadius="full"
                fontSize="xs"
                fontWeight="medium"
                zIndex="tooltip"
                boxShadow="md"
                backdropFilter={isAmbient ? "blur(4px)" : "none"}
                transition="all 0.3s ease"
                _hover={{ transform: "translateY(-2px)", boxShadow: "lg" }}
              >
                {selectedText.length} chars
              </Box>
            </Tooltip>
          )}
        </Box>

        {/* FloatingToolbar is now a child of the editor container above for correct sticky positioning. */}

        <LogAnalysisModal
          isOpen={isLogModalOpen}
          onClose={closeLogAnalysisModal}
          defaultPrompt={defaultLogPrompt}
          onSubmit={handleLogAnalysisSubmit}
        />

        {/* Results Modal */}
        <ResultsModal
          isOpen={isModalOpen}
          onClose={onModalClose}
          isLoading={isLoading && !modalContent}
          modalTitle={modalTitle}
          modalContent={modalContent}
          modalSources={modalSources}
          improvementVersions={improvementVersions}
          selectedVersionId={selectedVersionId}
          onVersionSelect={handleVersionSelect}
          originalText={originalText}
          reviewedContent={reviewedContent}
          editorRef={editorRef}
          includeSourcesInInsertion={includeSourcesInInsertion}
          setIncludeSourcesInInsertion={setIncludeSourcesInInsertion}
          onModalEditor={modalEditor}
          onRegenerate={() => {
            // Basic regenerate: if last action was research, rerun with same prompt
            if (modalTitle.toLowerCase().includes("research")) {
              const query = userPrompt || selectedText || "";
              const ctx = editorRef.current?.getText() || "";
              if (query) {
                handleResearch(query, ctx);
              }
            }
          }}
          onRegenerateWithQuery={(q: string) => {
            if (!q.trim()) return;
            const ctx = editorRef.current?.getText() || "";
            handleResearch(q, ctx);
          }}
          initialQuery={userPrompt || selectedText || ""}
        />

        {/* Research Jobs Panel */}
        <ResearchJobsPanel
          isOpen={isJobsPanelOpen}
          onClose={onJobsPanelClose}
          researchJobs={researchJobs as unknown as Record<string, ResearchJob>}
          activeJobs={activeJobs}
          completedJobs={completedJobs}
          failedJobs={failedJobs}
          onViewResults={viewJobResults}
          onCancelJob={cancelJob}
          onDismissJob={clearJobTracking}
        />

        {/* Research Notification Badge */}
        <ResearchNotificationBadge
          activeJobs={activeJobs}
          completedJobs={completedJobs}
          failedJobs={failedJobs}
          onOpen={onJobsPanelOpen}
        />

        <IncidentInputModal
          isOpen={incidentModalOpen}
          onClose={() => setIncidentModalOpen(false)}
          onIncidentLoaded={handleIncidentLoaded}
        />
        <HelpModal
          isOpen={showHelp}
          onClose={onHelpClose || (() => {})}
          onTryFeature={(action) => {
            // Handle "Try it" actions from help modal
            switch (action) {
              case "research":
                setShowAiPanel(true);
                setTimeout(() => {
                  const input = document.querySelector(
                    'input[placeholder*="Instruct the AI"]',
                  ) as HTMLInputElement;
                  if (input) {
                    input.focus();
                    setUserPrompt("Enter a topic to research...");
                    input.select();
                  }
                }, 100);
                break;
              case "review":
                onFullDocumentReview();
                break;
              case "incident-mode":
                setIsIncidentMode(true);
                break;
              case "snippets":
                onSetSnippetsOpen?.(true);
                break;
              case "shortcuts":
                onSetShortcutsOpen?.(true);
                break;
              case "settings":
                onSetSettingsOpen?.(true);
                break;
              case "clear-cache":
                clearAICache();
                toast({
                  title: "Cache cleared",
                  description: "AI response cache has been cleared",
                  status: "success",
                  duration: 2000,
                });
                break;
              default:
                console.log("Unknown help action:", action);
            }
          }}
        />
      </VStack>
    );
  },
);

KBEditor.displayName = "KBEditor";
export default KBEditor;
