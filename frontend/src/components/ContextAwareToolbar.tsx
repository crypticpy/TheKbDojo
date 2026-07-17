/**
 * ContextAwareToolbar.tsx
 *
 * A modern, context-aware toolbar that appears near selected text with:
 * - Smart positioning (above/below selection)
 * - AI chat input with expanding behavior
 * - Grouped tools with hover-to-expand functionality
 */

import React, { useState, useEffect, useRef, useCallback } from "react";
import { Editor } from "@tiptap/react";
import {
  Box,
  VStack,
  HStack,
  Input,
  Textarea,
  IconButton,
  useColorModeValue,
  Collapse,
  Text,
  ScaleFade,
  Button,
  Tooltip,
  Icon,
  Portal,
  useToast,
  Fade,
} from "@chakra-ui/react";
import CompactNodeProgress from "./CompactNodeProgress";
import {
  ChatIcon,
  SearchIcon,
  EditIcon,
  AddIcon,
  CloseIcon,
  ArrowUpIcon,
} from "@chakra-ui/icons";
import {
  FaSearch,
  FaSearchPlus,
  FaExpand,
  FaCompress,
  FaTags,
  FaQuestion,
  FaParagraph,
  FaKey,
  FaStickyNote,
  FaExclamationTriangle,
  FaInfoCircle,
  FaTable,
  FaCode,
  FaTerminal,
  FaListOl,
  FaProjectDiagram,
  FaLanguage,
  FaComment,
} from "react-icons/fa";
import { FaWandMagicSparkles } from "react-icons/fa6";
import { MdFormatQuote, MdSummarize } from "react-icons/md";
import { RiSparklingLine } from "react-icons/ri";
import { SiMermaid } from "react-icons/si";
import { GoWorkflow } from "react-icons/go";

// Import prompts
import {
  EXTRACT_KEYWORDS,
  BREAKDOWN_STEPS,
  CREATE_WORKFLOW_DESCRIPTION,
  CONVERT_TO_MERMAID,
  CREATE_TEXT_FLOWCHART,
  TRANSLATE_TEXT,
  GENERATE_EDITORIAL_COMMENT,
} from "../lib/prompts";

interface ToolGroup {
  id: string;
  icon: React.ElementType;
  label: string;
  color: string;
  tools: Tool[];
}

interface Tool {
  id: string;
  label: string;
  icon?: React.ElementType;
  action: () => void;
  shortcut?: string;
}

interface ContextAwareToolbarProps {
  editor: Editor | null;
  onImprove?: (text: string, prompt: string) => Promise<void> | void;
  onResearch?: (text: string) => Promise<void> | void;
  onDeepResearch?: (text: string) => Promise<void> | void;
  onAgentAction?: (
    action: string,
    text: string,
    options?: any,
  ) => Promise<void> | void;
  setUserPrompt?: (prompt: string) => void;
  isAmbient?: boolean;
}

const ContextAwareToolbar: React.FC<ContextAwareToolbarProps> = ({
  editor,
  onImprove,
  onResearch,
  onDeepResearch,
  onAgentAction,
  setUserPrompt,
}) => {
  // State
  const [isVisible, setIsVisible] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const [placement, setPlacement] = useState<"above" | "below">("above");
  const [selectedText, setSelectedText] = useState("");
  const [aiPrompt, setAiPrompt] = useState("");
  const [isAiInputExpanded, setIsAiInputExpanded] = useState(false);
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  const [hoverTimeout, setHoverTimeout] = useState<NodeJS.Timeout | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  // Refs
  const toolbarRef = useRef<HTMLDivElement>(null);
  const aiInputRef = useRef<HTMLTextAreaElement>(null);
  const positionTimeoutRef = useRef<NodeJS.Timeout>();

  // Hooks
  const toast = useToast();

  // Theme colors
  const bgColor = useColorModeValue(
    "rgba(255, 255, 255, 0.98)",
    "rgba(26, 32, 44, 0.98)",
  );
  const borderColor = useColorModeValue(
    "rgba(226, 232, 240, 0.8)",
    "rgba(74, 85, 104, 0.8)",
  );
  const shadowColor = useColorModeValue(
    "0 10px 25px rgba(0, 0, 0, 0.1), 0 0 0 1px rgba(0, 0, 0, 0.05)",
    "0 10px 25px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(255, 255, 255, 0.1)",
  );

  // Calculate toolbar position based on selection
  const calculatePosition = useCallback(() => {
    if (!editor || editor.state.selection.empty) {
      setIsVisible(false);
      return;
    }

    const { from, to } = editor.state.selection;
    const selectedTextContent = editor.state.doc.textBetween(from, to, " ");

    if (!selectedTextContent.trim()) {
      setIsVisible(false);
      return;
    }

    setSelectedText(selectedTextContent);

    // Get the coordinates of the selection
    const { view } = editor;
    const coords = view.coordsAtPos(from);
    const endCoords = view.coordsAtPos(to);

    // Calculate the center of the selection
    const selectionWidth = endCoords.left - coords.left;
    const centerX = coords.left + selectionWidth / 2;

    // Check if we have enough space above/below
    const viewportHeight = window.innerHeight;
    const toolbarHeight = 200; // Estimated height
    const { scrollY } = window;

    // Determine placement
    const spaceAbove = coords.top - scrollY;
    const spaceBelow = viewportHeight - (coords.bottom - scrollY);

    // Handle edge cases
    const isFullDocument = selectedTextContent.length > 1000; // Rough check

    if (isFullDocument) {
      // Center the toolbar in viewport
      setPosition({
        top: viewportHeight / 2 - toolbarHeight / 2,
        left: window.innerWidth / 2 - 200, // Center horizontally
      });
      setPlacement("above");
    } else {
      // Normal positioning
      const shouldPlaceAbove =
        spaceBelow < toolbarHeight && spaceAbove > toolbarHeight;

      setPlacement(shouldPlaceAbove ? "above" : "below");
      setPosition({
        top: shouldPlaceAbove
          ? coords.top - toolbarHeight - 10
          : coords.bottom + 10,
        left: Math.max(20, Math.min(centerX - 200, window.innerWidth - 420)),
      });
    }

    setIsVisible(true);
  }, [editor]);

  // Helper to wrap actions with processing state
  const wrapWithProcessing = (action: () => Promise<void> | void) => {
    return async () => {
      setIsProcessing(true);
      setIsVisible(false); // Hide toolbar immediately

      // Clear selection to prevent toolbar from reappearing
      if (editor) {
        editor.commands.setTextSelection(0);
      }

      try {
        const result = action();
        // If it's a promise, wait for it
        if (result && typeof result.then === "function") {
          await result;
        }
        setIsProcessing(false);
      } catch (error) {
        setIsProcessing(false);
        console.error("Tool action failed:", error);
      }
    };
  };

  // Tool groups definition
  const toolGroups: ToolGroup[] = [
    {
      id: "research",
      icon: SearchIcon,
      label: "Research",
      color: "green",
      tools: [
        {
          id: "research",
          label: "Research",
          icon: FaSearch,
          action: wrapWithProcessing(() => {
            if (onResearch && selectedText) {
              setUserPrompt?.(`Research: ${selectedText}`);
              onResearch(selectedText);
            }
          }),
          shortcut: "Ctrl+R",
        },
        {
          id: "deep-research",
          label: "Deep Research",
          icon: FaSearchPlus,
          action: wrapWithProcessing(() => {
            if (onDeepResearch && selectedText) {
              setUserPrompt?.(`Deep Research: ${selectedText}`);
              onDeepResearch(selectedText);
            }
          }),
        },
      ],
    },
    {
      id: "transform",
      icon: FaWandMagicSparkles,
      label: "Transform",
      color: "purple",
      tools: [
        {
          id: "paraphrase",
          label: "Paraphrase",
          icon: EditIcon,
          action: wrapWithProcessing(() => {
            if (onImprove && selectedText) {
              onImprove(selectedText, "Paraphrase this text professionally");
            }
          }),
          shortcut: "Ctrl+P",
        },
        {
          id: "summarize",
          label: "Summarize",
          icon: MdSummarize,
          action: wrapWithProcessing(() => {
            if (onImprove && selectedText) {
              onImprove(selectedText, "Summarize this concisely");
            }
          }),
          shortcut: "Ctrl+S",
        },
        {
          id: "expand",
          label: "Expand",
          icon: FaExpand,
          action: wrapWithProcessing(() => {
            if (onImprove && selectedText) {
              onImprove(selectedText, "Expand this content with more detail");
            }
          }),
        },
        {
          id: "simplify",
          label: "Simplify",
          icon: FaCompress,
          action: wrapWithProcessing(() => {
            if (onImprove && selectedText) {
              onImprove(selectedText, "Simplify this language");
            }
          }),
        },
        {
          id: "extract-keywords",
          label: "Extract Keywords",
          icon: FaKey,
          action: wrapWithProcessing(() => {
            if (onImprove && selectedText) {
              setUserPrompt?.(`Extract Keywords: ${selectedText}`);
              onImprove(selectedText, EXTRACT_KEYWORDS);
            }
          }),
        },
        {
          id: "translate",
          label: "Translate",
          icon: FaLanguage,
          action: wrapWithProcessing(() => {
            if (onImprove && selectedText) {
              setUserPrompt?.(`Translate: ${selectedText}`);
              onImprove(selectedText, TRANSLATE_TEXT());
            }
          }),
        },
      ],
    },
    {
      id: "format",
      icon: FaTable,
      label: "Format & Structure",
      color: "orange",
      tools: [
        {
          id: "format-table",
          label: "Format as Table",
          icon: FaTable,
          action: wrapWithProcessing(() => {
            if (onAgentAction && selectedText) {
              setUserPrompt?.(`Format as Table: ${selectedText}`);
              onAgentAction("format_table", selectedText);
            }
          }),
        },
        {
          id: "format-code",
          label: "Format as Code",
          icon: FaCode,
          action: wrapWithProcessing(() => {
            if (onAgentAction && selectedText) {
              setUserPrompt?.(`Format as Code: ${selectedText}`);
              onAgentAction("format_code", selectedText, {
                language_hint: "auto",
              });
            }
          }),
        },
        {
          id: "generate-code",
          label: "Generate Code/Command",
          icon: FaTerminal,
          action: wrapWithProcessing(() => {
            if (onAgentAction && selectedText) {
              setUserPrompt?.(`Generate Code/Cmd based on: ${selectedText}`);
              onAgentAction("generate_code", "", { prompt: selectedText });
            }
          }),
        },
        {
          id: "breakdown-steps",
          label: "Step by Step",
          icon: FaListOl,
          action: wrapWithProcessing(() => {
            if (onImprove && selectedText) {
              setUserPrompt?.(`Breakdown (step-by-step): ${selectedText}`);
              onImprove(selectedText, BREAKDOWN_STEPS);
            }
          }),
        },
        {
          id: "workflow",
          label: "Detailed Workflow",
          icon: GoWorkflow,
          action: wrapWithProcessing(() => {
            if (onImprove && selectedText) {
              setUserPrompt?.(`Breakdown (detailed-workflow): ${selectedText}`);
              onImprove(selectedText, CREATE_WORKFLOW_DESCRIPTION);
            }
          }),
        },
        {
          id: "mermaid",
          label: "Mermaid Diagram",
          icon: SiMermaid,
          action: wrapWithProcessing(() => {
            if (onImprove && selectedText) {
              setUserPrompt?.(`Breakdown (mermaid): ${selectedText}`);
              onImprove(selectedText, CONVERT_TO_MERMAID);
            }
          }),
        },
        {
          id: "flowchart",
          label: "Flowchart",
          icon: FaProjectDiagram,
          action: wrapWithProcessing(() => {
            if (onImprove && selectedText) {
              setUserPrompt?.(`Breakdown (flowchart): ${selectedText}`);
              onImprove(selectedText, CREATE_TEXT_FLOWCHART);
            }
          }),
        },
      ],
    },
    {
      id: "kcs",
      icon: FaStickyNote,
      label: "KCS Elements",
      color: "teal",
      tools: [
        {
          id: "add-note",
          label: "Add Note",
          icon: FaStickyNote,
          action: wrapWithProcessing(() => {
            if (onAgentAction && selectedText) {
              setUserPrompt?.(`Add Note about: ${selectedText}`);
              onAgentAction("add_note", selectedText);
            }
          }),
        },
        {
          id: "add-warning",
          label: "Add Warning",
          icon: FaExclamationTriangle,
          action: wrapWithProcessing(() => {
            if (onAgentAction && selectedText) {
              setUserPrompt?.(`Add Warning about: ${selectedText}`);
              onAgentAction("add_warning", selectedText);
            }
          }),
        },
        {
          id: "add-notice",
          label: "Add Notice",
          icon: FaInfoCircle,
          action: wrapWithProcessing(() => {
            if (onAgentAction && selectedText) {
              setUserPrompt?.(`Add Notice about: ${selectedText}`);
              onAgentAction("add_notice", "", { prompt: selectedText });
            }
          }),
        },
      ],
    },
    // IMPORTANT: Keep the "Enhance" group (with + icon) as the last item
    // This ensures the plus sign always appears on the far right
    {
      id: "enhance",
      icon: AddIcon,
      label: "Enhance",
      color: "blue",
      tools: [
        {
          id: "citation",
          label: "Add Citation",
          icon: MdFormatQuote,
          action: wrapWithProcessing(() => {
            if (onImprove && selectedText) {
              onImprove(selectedText, "Generate a citation for this");
            }
          }),
          shortcut: "Ctrl+Q",
        },
        {
          id: "tags",
          label: "Generate Tags",
          icon: FaTags,
          action: wrapWithProcessing(() => {
            if (onImprove && selectedText) {
              onImprove(selectedText, "Generate relevant tags");
            }
          }),
        },
        {
          id: "comment",
          label: "Add Comment",
          icon: FaComment,
          action: wrapWithProcessing(() => {
            if (onImprove && selectedText) {
              setUserPrompt?.(`Add Comment on: ${selectedText}`);
              onImprove(selectedText, GENERATE_EDITORIAL_COMMENT);
            }
          }),
        },
        {
          id: "faqs",
          label: "Generate FAQs",
          icon: FaQuestion,
          action: wrapWithProcessing(() => {
            if (onAgentAction) {
              onAgentAction("generate_faqs", "", {
                full_content: editor?.getHTML() || selectedText,
              });
            }
          }),
        },
        {
          id: "section",
          label: "Generate Section",
          icon: FaParagraph,
          action: wrapWithProcessing(() => {
            if (onAgentAction && selectedText) {
              onAgentAction("generate_section", "", {
                prompt: selectedText,
                full_content: editor?.getHTML(),
              });
            }
          }),
        },
      ],
    },
  ];

  // Handle AI prompt submission
  const handleAiSubmit = useCallback(async () => {
    if (!aiPrompt.trim() || !selectedText || !onImprove) {
      return;
    }

    setIsProcessing(true);
    setIsVisible(false); // Hide toolbar immediately

    // Clear selection to prevent toolbar from reappearing
    if (editor) {
      editor.commands.setTextSelection(0);
    }

    try {
      const result = onImprove(selectedText, aiPrompt);
      setAiPrompt("");
      setIsAiInputExpanded(false);

      // If it's a promise, wait for it
      if (result && typeof result.then === "function") {
        await result;
      }
      setIsProcessing(false);
    } catch (error) {
      setIsProcessing(false);
      toast({
        title: "Error",
        description: "Failed to process AI request",
        status: "error",
        duration: 3000,
      });
    }
  }, [aiPrompt, selectedText, onImprove, toast, editor]);

  // Listen to editor selection changes
  useEffect(() => {
    if (!editor) {
      return;
    }

    const updateToolbar = () => {
      if (positionTimeoutRef.current) {
        clearTimeout(positionTimeoutRef.current);
      }

      positionTimeoutRef.current = setTimeout(() => {
        calculatePosition();
      }, 100);
    };

    editor.on("selectionUpdate", updateToolbar);
    editor.on("update", updateToolbar);

    return () => {
      editor.off("selectionUpdate", updateToolbar);
      editor.off("update", updateToolbar);
      if (positionTimeoutRef.current) {
        clearTimeout(positionTimeoutRef.current);
      }
    };
  }, [editor, calculatePosition]);

  // Focus AI input when expanded
  useEffect(() => {
    if (isAiInputExpanded && aiInputRef.current) {
      aiInputRef.current.focus();
    }
  }, [isAiInputExpanded]);

  if (!isVisible && !isProcessing) {
    return null;
  }

  return (
    <Portal>
      {/* Progress Overlay - shows in center of screen with blurred background */}
      <Fade in={isProcessing}>
        {isProcessing && (
          <>
            {/* Backdrop without blur */}
            <Box
              position="fixed"
              top={0}
              left={0}
              right={0}
              bottom={0}
              bg="blackAlpha.700"
              zIndex={9998}
              onClick={(e) => e.preventDefault()}
            />

            {/* Progress Indicator directly on overlay */}
            <Box
              position="fixed"
              top="50%"
              left="50%"
              transform="translate(-50%, -50%) scale(4)"
              zIndex={9999}
            >
              <CompactNodeProgress hideMessage={true} />
            </Box>
          </>
        )}
      </Fade>

      {/* Toolbar - hide when processing */}
      {!isProcessing && (
        <ScaleFade in={isVisible} initialScale={0.9}>
          <Box
            ref={toolbarRef}
            position="fixed"
            top={`${position.top}px`}
            left={`${position.left}px`}
            zIndex={2000}
            bg={bgColor}
            backdropFilter="blur(12px)"
            borderRadius="12px"
            boxShadow={shadowColor}
            border="1px solid"
            borderColor={borderColor}
            p={2}
            minWidth={isAiInputExpanded ? "350px" : "280px"}
            maxWidth={isAiInputExpanded ? "450px" : "350px"}
            transition="all 0.2s ease"
            transform={
              placement === "above" ? "translateY(-10px)" : "translateY(10px)"
            }
            role="toolbar"
            aria-label="Context-aware AI toolbar"
          >
            <VStack spacing={2} align="stretch">
              {/* AI Chat Input */}
              <HStack spacing={2} alignItems="flex-start">
                <Icon
                  as={ChatIcon}
                  color={useColorModeValue("blue.500", "blue.300")}
                  boxSize={5}
                  mt={1}
                />
                <Box flex={1}>
                  <Collapse
                    in={isAiInputExpanded}
                    animateOpacity
                    startingHeight={0}
                  >
                    <Box position="relative" width="100%">
                      <Textarea
                        ref={aiInputRef}
                        value={aiPrompt}
                        onChange={(e) => setAiPrompt(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && e.shiftKey === false) {
                            e.preventDefault();
                            handleAiSubmit();
                          }
                        }}
                        placeholder="Ask AI to transform this text..."
                        size="sm"
                        resize="none"
                        minH="60px"
                        maxH="120px"
                        overflowY="auto"
                        rows={Math.min(
                          4,
                          Math.max(2, aiPrompt.split("\n").length),
                        )}
                        isDisabled={isProcessing}
                        bg={useColorModeValue("gray.50", "gray.800")}
                        borderColor={useColorModeValue("gray.300", "gray.600")}
                        borderWidth="1px"
                        borderRadius="md"
                        pr="40px" // Make room for submit button
                        _hover={{
                          bg: useColorModeValue("gray.100", "gray.750"),
                          borderColor: useColorModeValue(
                            "gray.400",
                            "gray.500",
                          ),
                        }}
                        _focus={{
                          bg: useColorModeValue("white", "gray.700"),
                          borderColor: "blue.400",
                          boxShadow: "0 0 0 1px rgba(66, 153, 225, 0.3)",
                        }}
                        fontSize="sm"
                        transition="all 0.2s"
                      />
                      <IconButton
                        aria-label="Submit prompt"
                        icon={<ArrowUpIcon />}
                        size="xs"
                        position="absolute"
                        bottom="6px"
                        right="6px"
                        isDisabled={!aiPrompt.trim() || isProcessing}
                        onClick={handleAiSubmit}
                        colorScheme="blue"
                        borderRadius="full"
                        zIndex={1}
                        pointerEvents="all"
                        _hover={{
                          transform: "scale(1.05)",
                        }}
                        _active={{
                          transform: "scale(0.95)",
                        }}
                        transition="all 0.1s"
                        onMouseDown={(e) => {
                          // Prevent the button click from blurring the textarea
                          e.preventDefault();
                        }}
                      />
                    </Box>
                  </Collapse>
                  <Collapse in={!isAiInputExpanded}>
                    <Button
                      size="sm"
                      variant="ghost"
                      width="full"
                      justifyContent="flex-start"
                      onClick={() => setIsAiInputExpanded(true)}
                      leftIcon={<RiSparklingLine />}
                      fontWeight="normal"
                      borderWidth="1px"
                      borderColor={useColorModeValue("gray.200", "gray.700")}
                      color={useColorModeValue("gray.600", "gray.400")}
                      _hover={{
                        bg: useColorModeValue("gray.50", "gray.750"),
                        color: useColorModeValue("gray.800", "gray.200"),
                        borderColor: useColorModeValue("gray.300", "gray.600"),
                      }}
                    >
                      Ask AI...
                    </Button>
                  </Collapse>
                </Box>
                {isAiInputExpanded && (
                  <IconButton
                    aria-label="Close AI input"
                    icon={<CloseIcon />}
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setIsAiInputExpanded(false);
                      setAiPrompt("");
                    }}
                    mt={1}
                  />
                )}
              </HStack>

              {/* Tool Groups */}
              <HStack spacing={2} wrap="wrap">
                {toolGroups.map((group) => (
                  <Box
                    key={group.id}
                    position="relative"
                    onMouseEnter={() => {
                      if (hoverTimeout) {
                        clearTimeout(hoverTimeout);
                        setHoverTimeout(null);
                      }
                      setActiveGroup(group.id);
                    }}
                    onMouseLeave={() => {
                      const timeout = setTimeout(() => {
                        setActiveGroup(null);
                      }, 100); // Small delay to allow moving to dropdown
                      setHoverTimeout(timeout);
                    }}
                  >
                    <Tooltip
                      label={group.label}
                      placement="top"
                      hasArrow
                      isDisabled={activeGroup === group.id}
                    >
                      <IconButton
                        aria-label={group.label}
                        icon={<Icon as={group.icon} />}
                        size="sm"
                        colorScheme={group.color}
                        variant={activeGroup === group.id ? "solid" : "ghost"}
                      />
                    </Tooltip>

                    {/* Expanded Tools */}
                    <ScaleFade in={activeGroup === group.id} initialScale={0.8}>
                      {activeGroup === group.id && (
                        <Box
                          position="absolute"
                          top="full"
                          left={0}
                          mt={1}
                          bg={bgColor}
                          borderRadius="md"
                          boxShadow="lg"
                          border="1px solid"
                          borderColor={borderColor}
                          p={2}
                          minWidth="180px"
                          zIndex={3000}
                          onMouseEnter={() => {
                            if (hoverTimeout) {
                              clearTimeout(hoverTimeout);
                              setHoverTimeout(null);
                            }
                          }}
                          onMouseLeave={() => {
                            setActiveGroup(null);
                          }}
                        >
                          <VStack spacing={1} align="stretch">
                            {group.tools.map((tool) => (
                              <Button
                                key={tool.id}
                                size="sm"
                                variant="ghost"
                                justifyContent="flex-start"
                                leftIcon={
                                  tool.icon ? (
                                    <Icon as={tool.icon} />
                                  ) : undefined
                                }
                                rightIcon={
                                  tool.shortcut ? (
                                    <Text fontSize="xs" color="gray.500">
                                      {tool.shortcut}
                                    </Text>
                                  ) : undefined
                                }
                                onClick={(e) => {
                                  e.stopPropagation();
                                  tool.action();
                                  setActiveGroup(null);
                                }}
                                w="full"
                                minH="32px"
                                _hover={{
                                  bg: useColorModeValue("gray.100", "gray.700"),
                                }}
                              >
                                {tool.label}
                              </Button>
                            ))}
                          </VStack>
                        </Box>
                      )}
                    </ScaleFade>
                  </Box>
                ))}
              </HStack>
            </VStack>
          </Box>
        </ScaleFade>
      )}
    </Portal>
  );
};

export default ContextAwareToolbar;
