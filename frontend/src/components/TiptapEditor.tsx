// src/components/Editor.tsx
import React, { useRef, useEffect } from "react";
import { EditorContent, useEditor, Editor } from "@tiptap/react";
import { errorLog } from "./KBEditor/utils/debug";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Highlight from "@tiptap/extension-highlight";
import Typography from "@tiptap/extension-typography";
import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableHeader from "@tiptap/extension-table-header";
import TableCell from "@tiptap/extension-table-cell";
import CodeBlock from "@tiptap/extension-code-block";
import TextStyle from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";
// Custom KCS Nodes
import KCSNoteNode from "./tiptap-extensions/KCSNoteNode";
import KCSWarningNode from "./tiptap-extensions/KCSWarningNode";
import KCSNoticeNode from "./tiptap-extensions/KCSNoticeNode";
// Mermaid extension
import Mermaid from "./tiptap-extensions/MermaidExtension";
// Mermaid library import

import { Box, useColorModeValue, useColorMode } from "@chakra-ui/react";
import "../styles/editorStyles.css"; // Import custom editor styles

const isDev = process.env.NODE_ENV !== "production";

// Import as the actual exported type
let mermaidLib: import("mermaid").Mermaid | null = null;

interface EditorProps {
  initialContent?: string;
  onUpdate?: (editor: Editor) => void;
  editorRef?: React.MutableRefObject<Editor | null>;
}

const TiptapEditor: React.FC<EditorProps> = ({
  initialContent = "", // Default to empty, use Placeholder extension
  onUpdate,
  editorRef,
  // Remove destructuring of old toolbar props
}) => {
  const editorBorderColor = useColorModeValue("gray.200", "gray.600");
  const editorFocusBorderColor = useColorModeValue("blue.500", "blue.300");
  const editorContainerRef = useRef<HTMLDivElement>(null);
  const updateTimeoutRef = useRef<number | null>(null);

  const { colorMode } = useColorMode();

  // Load mermaid only once when the editor mounts
  useEffect(() => {
    const loadMermaid = async () => {
      if (!mermaidLib) {
        const mod = await import("mermaid");
        mermaidLib = mod.default;

        // Initialize with default settings
        mermaidLib.initialize({
          startOnLoad: true,
          theme: "default",
          securityLevel: "loose",
          fontFamily: "inherit",
        });
      }
    };

    loadMermaid().catch((err) => {
      errorLog("Failed to load mermaid", err);
    });
  }, []); // Empty deps - load only once

  // Update mermaid theme when color mode changes
  useEffect(() => {
    if (mermaidLib) {
      // Update only the theme configuration
      mermaidLib.initialize({
        startOnLoad: true,
        theme: colorMode === "dark" ? "dark" : "default",
        securityLevel: "loose",
        fontFamily: "inherit",
      });

      // Re-render existing diagrams with new theme
      const diagrams = document.querySelectorAll(".mermaid");
      if (diagrams.length > 0) {
        mermaidLib.init();
      }
    }
  }, [colorMode]);

  useEffect(() => {
    return () => {
      if (updateTimeoutRef.current) {
        clearTimeout(updateTimeoutRef.current);
      }
    };
  }, []);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] }, // Limit heading levels if desired
        bulletList: { HTMLAttributes: { class: "list-disc pl-6" } },
        orderedList: { HTMLAttributes: { class: "list-decimal pl-6" } },
        blockquote: { HTMLAttributes: { class: "border-l-4 pl-4 italic" } }, // Basic blockquote style
        // Disable the default code block since we'll use our custom one
        codeBlock: false,
      }),
      Placeholder.configure({
        placeholder: "Start crafting your knowledge base article…",
      }),
      Highlight.configure({ multicolor: true }), // Allow different highlight colors
      Typography, // Apply smart quotes, etc.
      // Added new extensions
      Image, // Basic image support
      Link.configure({
        openOnClick: false, // Don't open links automatically on click
        autolink: true, // Automatically detect links as user types
        HTMLAttributes: {
          // Add security and UX attributes to links
          target: "_blank",
          rel: "noopener noreferrer nofollow",
        },
      }),
      Table.configure({
        resizable: true, // Allow column resizing
      }),
      TableRow,
      TableHeader,
      TableCell,
      // Add CodeBlock with language support
      CodeBlock.configure({
        HTMLAttributes: {
          class: "code-block",
        },
        languageClassPrefix: "language-",
      }),
      // Add Mermaid extension
      Mermaid.configure({
        HTMLAttributes: {
          class: "mermaid-diagram",
        },
      }),
      // Add custom KCS Nodes
      KCSNoteNode,
      KCSWarningNode,
      KCSNoticeNode,
      // Add text styling extensions
      TextStyle,
      Color,
    ],
    content: initialContent,
    // Fix SSR-related issues by explicitly setting this to false
    immediatelyRender: false,
    // Ensure the editor initializes correctly
    autofocus: false,
    enableInputRules: true,
    enablePasteRules: true,
    editorProps: {
      attributes: {
        // Use TailwindCSS prose classes for base styling + custom class
        class: `prose dark:prose-invert max-w-none focus:outline-none tiptap-kb-editor`,
      },
      handleClick: () => {
        // Ensure focus and selection events fire properly
        isDev && console.log("Editor clicked");
        return false; // Allow default handling
      },
      handleDOMEvents: {
        focus: () => {
          isDev && console.log("Editor focused");
          return false; // Allow default handling
        },
        mouseup: (view, event) => {
          isDev && console.log("Mouse up in editor");
          // Let selection happen naturally, then notify after a tiny delay
          if (updateTimeoutRef.current) {
            clearTimeout(updateTimeoutRef.current);
          }
          updateTimeoutRef.current = window.setTimeout(() => {
            if (
              onUpdate &&
              view.state &&
              !view.state.selection.empty &&
              editor
            ) {
              onUpdate(editor);
            }
          }, 10);
          return false; // Allow default handling
        },
      },
    },
    onUpdate: ({ editor }) => {
      try {
        // Debug log for editor update
        isDev &&
          console.log("Editor update triggered", {
            hasSelection: !editor.state.selection.empty,
            selectionFrom: editor.state.selection.from,
            selectionTo: editor.state.selection.to,
            hasContent: editor.getHTML() !== "<p></p>",
            isEditable: editor.isEditable,
          });

        if (onUpdate) {
          onUpdate(editor);
        }
      } catch (error) {
        console.error("Error in TiptapEditor onUpdate:", error);
      }
    },

    // Add selection change handler
    onSelectionUpdate: ({ editor }) => {
      try {
        isDev &&
          console.log("Selection update triggered", {
            hasSelection: !editor.state.selection.empty,
            selectionFrom: editor.state.selection.from,
            selectionTo: editor.state.selection.to,
          });

        if (onUpdate) {
          onUpdate(editor);
        }
      } catch (error) {
        console.error("Error in TiptapEditor onSelectionUpdate:", error);
      }
    },
    onCreate: ({ editor }) => {
      if (editorRef) {
        editorRef.current = editor;
      }
    },
    onDestroy: () => {
      if (editorRef) {
        editorRef.current = null;
      }
    },
    // Additional editor configuration
    editable: true,
  });

  return (
    <Box
      ref={editorContainerRef}
      className="tiptap-editor-wrapper" // Keep wrapper class if needed for styling
      border="1px solid"
      borderColor={editorBorderColor}
      borderRadius="md"
      _focusWithin={{
        borderColor: editorFocusBorderColor,
        boxShadow: `0 0 0 1px ${editorFocusBorderColor}`,
      }}
      transition="border-color 0.2s, box-shadow 0.2s"
      position="relative" // Keep relative if needed for other absolutely positioned children (like character count)
      flex={1} // Allow editor wrapper to grow in Flex container
      minWidth={0} // Prevent flex overflow issues
    >
      <EditorContent editor={editor} />

      {/* REMOVED FloatingToolbar instance */}
      {/* <FloatingToolbar
        editor={editor}
        onCite={onCite}
        onResearch={onResearch}
        onParaphrase={onParaphrase}
        onFactCheck={onFactCheck}
        onSummarize={onSummarize}
      /> */}
    </Box>
  );
};

export default TiptapEditor;
