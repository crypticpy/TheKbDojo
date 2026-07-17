// src/components/Editor.tsx
import React, { useRef } from "react";
import { EditorContent, useEditor, Editor } from "@tiptap/react";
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
import { Box, useColorModeValue } from "@chakra-ui/react";
import "../styles/editorStyles.css"; // Import custom editor styles
import ContextAwareToolbar from "./ContextAwareToolbar"; // Import context-aware toolbar
// Custom KCS Nodes
import KCSNoteNode from "./tiptap-extensions/KCSNoteNode";
import KCSWarningNode from "./tiptap-extensions/KCSWarningNode";
import KCSNoticeNode from "./tiptap-extensions/KCSNoticeNode";
// Mermaid extension
import Mermaid from "./tiptap-extensions/MermaidExtension";

// Simplified EditorProps: Only include props directly needed by TiptapEditor
// or those that need to be passed down to ContextAwareToolbar
interface EditorProps {
  initialContent?: string;
  onUpdate?: (editor: Editor) => void;
  editorRef?: React.MutableRefObject<Editor | null>;
  // Props passed directly to ContextAwareToolbar
  onResearch?: (text: string) => void;
  onDeepResearch?: (text: string) => void;
  onImprove?: (text: string, prompt: string) => void; // For simpler transformations
  onAgentAction?: (action: string, text: string, options?: any) => void; // For agent-driven tasks
  setUserPrompt?: (prompt: string) => void;
  isAmbient?: boolean;
}

const TiptapEditor: React.FC<EditorProps> = ({
  initialContent = "",
  onUpdate,
  editorRef,
  // Destructure only the necessary props to pass down
  onResearch,
  onDeepResearch,
  onImprove,
  onAgentAction,
  setUserPrompt,
  isAmbient = false,
}) => {
  // Enhanced styling with ambient mode support
  const editorBorderColor = useColorModeValue(
    isAmbient ? "rgba(226, 232, 240, 0.6)" : "gray.200",
    isAmbient ? "rgba(74, 85, 104, 0.6)" : "gray.600",
  );
  const editorFocusBorderColor = useColorModeValue(
    isAmbient ? "brand.400" : "blue.500",
    isAmbient ? "brand.300" : "blue.300",
  );
  const editorBg = useColorModeValue(
    isAmbient ? "rgba(255, 255, 255, 0.7)" : "white",
    isAmbient ? "rgba(45, 55, 72, 0.7)" : "gray.800",
  );
  const editorContainerRef = useRef<HTMLDivElement>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        bulletList: { HTMLAttributes: { class: "list-disc pl-6" } },
        orderedList: { HTMLAttributes: { class: "list-decimal pl-6" } },
        blockquote: { HTMLAttributes: { class: "border-l-4 pl-4 italic" } },
        codeBlock: false, // Disable codeBlock from StarterKit to use the extension
      }),
      Placeholder.configure({
        placeholder: "Start crafting your knowledge base article…",
      }),
      Highlight.configure({ multicolor: true }),
      Typography,
      Image.configure({
        HTMLAttributes: {
          class: "rounded-lg shadow-md",
        },
      }),
      Link.configure({
        openOnClick: false,
        HTMLAttributes: {
          class: "text-blue-500 hover:text-blue-700 underline",
        },
      }),
      Table.configure({
        resizable: true,
      }),
      TableRow,
      TableHeader,
      TableCell,
      CodeBlock.configure({
        HTMLAttributes: {
          class: "rounded-md bg-gray-900 text-gray-100 p-4 overflow-x-auto",
        },
      }),
      // Custom KCS Nodes
      KCSNoteNode,
      KCSWarningNode,
      KCSNoticeNode,
      // Mermaid extension
      Mermaid,
    ],
    content: initialContent,
    editorProps: {
      attributes: {
        class: `prose dark:prose-invert max-w-none focus:outline-none tiptap-kb-editor`,
      },
    },
    onUpdate: ({ editor }) => {
      if (onUpdate) {
        onUpdate(editor);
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
    immediatelyRender: false,
  });

  return (
    <Box
      ref={editorContainerRef}
      className={`tiptap-editor-wrapper ${isAmbient ? "ambient" : ""}`}
      border="1px solid"
      borderColor={editorBorderColor}
      borderRadius="lg"
      bg={editorBg}
      backdropFilter={isAmbient ? "blur(8px)" : "none"}
      boxShadow={isAmbient ? "md" : "sm"}
      _focusWithin={{
        borderColor: editorFocusBorderColor,
        boxShadow: `0 0 0 1px ${editorFocusBorderColor}`,
      }}
      transition="all 0.3s ease"
      position="relative"
    >
      <EditorContent editor={editor} />

      <ContextAwareToolbar
        editor={editor}
        onImprove={onImprove}
        onResearch={onResearch}
        onDeepResearch={onDeepResearch}
        onAgentAction={onAgentAction}
        setUserPrompt={setUserPrompt}
        isAmbient={isAmbient}
      />
    </Box>
  );
};

export default TiptapEditor;
