import React, { useRef, useEffect, useState, useMemo } from "react";
import {
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalFooter,
  ModalBody,
  ModalCloseButton,
  Box,
  Text,
  Button,
  Flex,
  useColorModeValue,
  useColorMode,
  useToast,
  SkeletonText,
  HStack,
  VStack,
  Input,
} from "@chakra-ui/react";
import { EditorContent } from "@tiptap/react";
import { saveAs } from "file-saver";
import { ResultsModalProps } from "../../types";
import {
  renderAgentContent,
  RenderedAgentContent,
} from "../../utils/agentContent";
import ModalHeaderActions from "./ModalHeaderActions";
import ImprovementVersions from "./ImprovementVersions";
import SourcesCarousel from "./SourcesCarousel";
import InsertionControls, { InsertMode } from "./InsertionControls";
import { renderMermaidDiagrams } from "./mermaidRenderer";
import { exportContentAsPdf } from "./pdfExport";
import { useInsertionActions } from "./useInsertionActions";

const ResultsModal: React.FC<ResultsModalProps> = ({
  isOpen,
  onClose,
  isLoading = false,
  modalTitle,
  modalContent,
  modalSources,
  improvementVersions = [],
  selectedVersionId,
  onVersionSelect,
  originalText,
  reviewedContent,
  editorRef,
  includeSourcesInInsertion,
  setIncludeSourcesInInsertion,
  onModalEditor,
  onRegenerate,
  onRegenerateWithQuery,
  initialQuery,
}) => {
  const modalEditorBorderColor = useColorModeValue("gray.200", "gray.600");
  const cardHoverBg = useColorModeValue("gray.50", "gray.700");
  const flexBg = useColorModeValue("gray.100", "gray.600");
  const validIconColor = useColorModeValue("gray.600", "gray.300");
  const invalidIconColor = useColorModeValue("orange.500", "orange.300");
  const subtleTextColor = useColorModeValue("gray.500", "gray.400");
  const { colorMode } = useColorMode();
  const toast = useToast();

  // Add refs
  const closeButtonRef = useRef(null);
  const contentRef = useRef<HTMLDivElement>(null);

  // Add export loading states
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [isExportingWord, setIsExportingWord] = useState(false);
  const [refineQuery, setRefineQuery] = useState(initialQuery || "");

  const renderedModalContent = useMemo<RenderedAgentContent | null>(
    () => (modalContent ? renderAgentContent(modalContent) : null),
    [modalContent],
  );

  const renderedImprovementVersions = useMemo(
    () =>
      improvementVersions.map((version) => ({
        ...version,
        rendered: renderAgentContent(version.improved_text),
      })),
    [improvementVersions],
  );

  const selectedImprovementRendered = useMemo<RenderedAgentContent | null>(
    () =>
      renderedImprovementVersions.find(
        (version) => version.version_id === selectedVersionId,
      )?.rendered ?? null,
    [renderedImprovementVersions, selectedVersionId],
  );

  const renderedSources = useMemo<RenderedAgentContent | null>(() => {
    if (!modalSources || modalSources.length === 0) {
      return null;
    }
    const escape = (value: string) =>
      value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

    const sourceItems = modalSources
      .map((s) => {
        const url =
          s.url && (s.url.startsWith("http://") || s.url.startsWith("https://"))
            ? s.url
            : "#";
        const title = s.title || s.url || "Source";
        return `<li><a href="${url}" target="_blank" rel="noopener noreferrer">${escape(title)}</a></li>`;
      })
      .join("");

    const html = `<br/><h3>Sources</h3><ul>${sourceItems}</ul>`;
    return renderAgentContent({ content: html, format: "html" });
  }, [modalSources]);

  const getModalEditorRendered = (): RenderedAgentContent | null => {
    if (!onModalEditor || onModalEditor.isDestroyed || onModalEditor.isEmpty) {
      return null;
    }
    return renderAgentContent({
      content: onModalEditor.getHTML(),
      format: "html",
    });
  };

  const getActiveRenderedContent = (): RenderedAgentContent | null => {
    if (selectedImprovementRendered) {
      return selectedImprovementRendered;
    }
    const editorRendered = getModalEditorRendered();
    if (editorRendered) {
      return editorRendered;
    }
    return renderedModalContent;
  };

  const displayRenderedContent =
    selectedImprovementRendered ?? renderedModalContent;

  const hasRenderableContent =
    !!renderedModalContent ||
    !!selectedImprovementRendered ||
    !!(onModalEditor && !onModalEditor.isEmpty);

  // Persist sources toggle preference
  useEffect(() => {
    try {
      const saved = localStorage.getItem("kb_sources_toggle");
      if (saved !== null) {
        setIncludeSourcesInInsertion(saved === "1");
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(
        "kb_sources_toggle",
        includeSourcesInInsertion ? "1" : "0",
      );
    } catch {}
  }, [includeSourcesInInsertion]);

  const mermaidSourceHtml =
    selectedImprovementRendered?.html ?? renderedModalContent?.html ?? "";

  // Process Mermaid diagrams in modal content when it opens
  useEffect(() => {
    if (isOpen && contentRef.current && mermaidSourceHtml) {
      const timer = setTimeout(() => {
        const container = contentRef.current;
        if (container) {
          renderMermaidDiagrams(
            container,
            colorMode === "dark" ? "dark" : "default",
          );
        }
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [isOpen, mermaidSourceHtml, colorMode]);

  // Determine if this is a troubleshooting result or research result
  const lowerTitle = modalTitle.toLowerCase();
  const isTroubleshooting =
    lowerTitle.includes("troubleshoot") || lowerTitle.includes("solution");
  const isResearch = lowerTitle.includes("research");

  // Determine if this is a KB-IT result
  const isKBIT = modalTitle.toLowerCase().includes("servicenow kb article");
  const isExportable = isKBIT || isResearch || hasRenderableContent;

  // Export handlers (PDF/JSON) for research/KB-IT
  const handleExportPDF = async () => {
    setIsExportingPDF(true);

    try {
      const activeContent = getActiveRenderedContent();
      const htmlContent = activeContent?.html ?? "";
      const sourcesHtml = renderedSources?.html ?? "";
      const filename = isKBIT ? "kb-article.pdf" : "research-results.pdf";

      await exportContentAsPdf(modalTitle, htmlContent, sourcesHtml, filename);
    } catch (error) {
      console.error("PDF export error:", error);
      toast({
        title: "PDF export failed",
        description: error instanceof Error ? error.message : String(error),
        status: "error",
        duration: 4000,
        isClosable: true,
      });
    } finally {
      setIsExportingPDF(false);
    }
  };

  const handleExportWord = () => {
    if (!onModalEditor) {
      return;
    }

    setIsExportingWord(true);

    const content = onModalEditor.getHTML();
    const styles = `
      <style>
        body { font-family: Arial, sans-serif; }
        h1, h2, h3 { color: #333; }
        .kb-symptoms, .kb-cause, .kb-resolution { margin: 10px 0; padding: 10px; background: #f5f5f5; }
      </style>
    `;

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>KB Article</title>
          ${styles}
        </head>
        <body>
          ${content}
        </body>
      </html>
    `;

    const blob = new Blob([html], { type: "application/msword" });
    saveAs(blob, "kb-article.doc");

    setIsExportingWord(false);
  };

  // Build the { title, html } payload for the "Publish to ServiceNow" action.
  // Title preference: first <h1>/<h2> in the article -> first non-empty
  // plain-text line -> the modal's own title. Clamped to the backend's
  // 300-char title limit.
  const getArticle = (): { title: string; html: string } => {
    const activeContent = getActiveRenderedContent();
    const html = activeContent?.html ?? "";

    let title = "";
    if (html && typeof DOMParser !== "undefined") {
      const doc = new DOMParser().parseFromString(html, "text/html");
      const heading = doc.querySelector("h1, h2");
      title = heading?.textContent?.trim() || "";
    }
    if (!title) {
      const plainText = activeContent?.plainText ?? "";
      const firstLine = plainText
        .split("\n")
        .map((line) => line.trim())
        .find((line) => line.length > 0);
      title = firstLine || "";
    }
    if (!title) {
      title = modalTitle;
    }

    return { title: title.slice(0, 300), html };
  };

  const handleExportJSON = () => {
    const activeContent = getActiveRenderedContent();
    const payload = {
      title: modalTitle,
      content_html: activeContent?.html ?? "",
      content_markdown: activeContent?.markdown ?? "",
      content_plain_text: activeContent?.plainText ?? "",
      sources: modalSources || [],
      exported_at: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    saveAs(blob, isResearch ? "research-results.json" : "modal-content.json");
  };

  // Insert mode selector: HTML / Markdown / Plain
  const [insertMode, setInsertMode] = useState<InsertMode>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("kb_insert_mode");
      if (saved === "markdown" || saved === "plain" || saved === "html")
        return saved as InsertMode;
    }
    return "html";
  });
  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("kb_insert_mode", insertMode);
    }
  }, [insertMode]);

  // Modal content insertion handlers (Insert/Replace/Add-to-bottom/Insert-at-top/Copy)
  const {
    handleInsertContent,
    handleReplaceContent,
    handleAddContentToBottom,
    handleInsertAtTop,
    handleCopyPlain,
    handleCopyMarkdown,
  } = useInsertionActions({
    editorRef,
    insertMode,
    includeSourcesInInsertion,
    renderedSources,
    getActiveRenderedContent,
    onClose,
  });

  // Handler to apply the reviewed content from the modal
  const applyReviewedContent = () => {
    const editor = editorRef.current;
    if (!editor) {
      return;
    }

    if (onModalEditor && !onModalEditor.isEmpty) {
      editor.commands.setContent(onModalEditor.getHTML(), true);
      onClose();
      return;
    }

    if (reviewedContent) {
      const rendered = renderAgentContent(reviewedContent);
      editor.commands.setContent(rendered.html, true);
      // Toast is handled in parent component
    }
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="6xl"
      scrollBehavior="inside"
      blockScrollOnMount={false}
      closeOnOverlayClick={true}
      motionPreset="scale"
      initialFocusRef={closeButtonRef}
      returnFocusOnClose={true}
    >
      <ModalOverlay
        bg="blackAlpha.600"
        backdropFilter="blur(2px)"
        zIndex="modal"
      />
      <ModalContent
        maxH="85vh"
        maxW={{ base: "95vw", md: "90vw", lg: "80vw", xl: "1400px" }}
        boxShadow="2xl"
        zIndex="modal"
      >
        <ModalHeader pb={2}>
          <VStack align="stretch" spacing={2} pr={8}>
            <Text fontSize="lg" fontWeight="bold">
              {modalTitle}
            </Text>

            {/* Action buttons toolbar */}
            <ModalHeaderActions
              reviewedContent={reviewedContent}
              modalTitle={modalTitle}
              onModalEditor={onModalEditor}
              applyReviewedContent={applyReviewedContent}
              isExportable={isExportable}
              handleExportPDF={handleExportPDF}
              isExportingPDF={isExportingPDF}
              isKBIT={isKBIT}
              handleExportWord={handleExportWord}
              isExportingWord={isExportingWord}
              handleExportJSON={handleExportJSON}
              onRegenerate={onRegenerate}
              getArticle={getArticle}
              contentKey={modalContent}
            />
          </VStack>
        </ModalHeader>
        <ModalCloseButton ref={closeButtonRef} />
        <ModalBody overflowY="auto">
          {/* Display Original Text for improvement versions */}
          {improvementVersions.length > 0 && originalText && (
            <Box mb={4}>
              <Text fontWeight="semibold" mb={2}>
                Original Text:
              </Text>
              <Box
                p={3}
                borderWidth="1px"
                borderRadius="md"
                borderColor={modalEditorBorderColor}
                bg={useColorModeValue("gray.50", "gray.700")}
                fontSize="sm"
                fontStyle="italic"
              >
                {originalText}
              </Box>
            </Box>
          )}

          {/* Improvement Version Selection with Toggle */}
          {improvementVersions.length > 0 && onVersionSelect && (
            <ImprovementVersions
              renderedImprovementVersions={renderedImprovementVersions}
              selectedVersionId={selectedVersionId}
              onVersionSelect={onVersionSelect}
            />
          )}

          {/* Refine query UI for research */}
          {isResearch && (
            <HStack mb={3}>
              <Input
                placeholder="Refine research query..."
                value={refineQuery}
                onChange={(e) => setRefineQuery(e.target.value)}
                size="sm"
              />
              <Button
                size="sm"
                onClick={() =>
                  onRegenerateWithQuery && onRegenerateWithQuery(refineQuery)
                }
                isDisabled={!onRegenerateWithQuery || !refineQuery.trim()}
              >
                Regenerate
              </Button>
            </HStack>
          )}

          {/* Display Modal Tiptap Editor - Hide when showing improvement versions */}
          {improvementVersions.length === 0 && (
            <Box
              mb={4}
              minH="204px"
              borderWidth={onModalEditor ? "1px" : "0px"}
              borderRadius="md"
              borderColor={modalEditorBorderColor}
              p={onModalEditor ? 2 : 0}
              overflow="hidden"
              transition="border 0.2s, padding 0.2s"
              ref={contentRef}
            >
              {isLoading || (!onModalEditor && !displayRenderedContent) ? (
                <SkeletonText noOfLines={6} spacing={4} mt={2} />
              ) : onModalEditor ? (
                <EditorContent editor={onModalEditor} />
              ) : (
                <div
                  className="raw-content-display tiptap-kb-editor"
                  dangerouslySetInnerHTML={{
                    __html: displayRenderedContent?.html ?? "",
                  }}
                />
              )}
            </Box>
          )}

          {/* Display sources if available (for research) */}
          {modalSources.length > 0 && (
            <SourcesCarousel
              modalSources={modalSources}
              cardHoverBg={cardHoverBg}
              flexBg={flexBg}
              validIconColor={validIconColor}
              invalidIconColor={invalidIconColor}
              subtleTextColor={subtleTextColor}
            />
          )}

          {/* Display reviewed content message (content is now in modalEditor) */}
          {reviewedContent && modalTitle === "Full Document Review" && (
            <Text fontSize="sm" mt={2} fontStyle="italic">
              Review the suggested changes above. You can edit them directly
              before applying.
            </Text>
          )}
        </ModalBody>
        <ModalFooter>
          {/* Insertion and editing options only */}
          <InsertionControls
            onModalEditor={onModalEditor}
            insertMode={insertMode}
            setInsertMode={setInsertMode}
            isResearch={isResearch}
            isTroubleshooting={isTroubleshooting}
            handleInsertAtTop={handleInsertAtTop}
            handleInsertContent={handleInsertContent}
            handleReplaceContent={handleReplaceContent}
            handleAddContentToBottom={handleAddContentToBottom}
            onCopyPlain={handleCopyPlain}
            onCopyMarkdown={handleCopyMarkdown}
            modalSources={modalSources}
            reviewedContent={reviewedContent}
            includeSourcesInInsertion={includeSourcesInInsertion}
            setIncludeSourcesInInsertion={setIncludeSourcesInInsertion}
            onClose={onClose}
          />
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export default ResultsModal;
