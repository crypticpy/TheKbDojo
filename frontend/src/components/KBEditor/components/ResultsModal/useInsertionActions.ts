import { Editor } from "@tiptap/react";
import { RenderedAgentContent } from "../../utils/agentContent";
import { insertHtmlContent } from "../../utils/editorContent";
import { InsertMode } from "./InsertionControls";

export interface InsertionPayload {
  html: string;
  markdown: string;
  plainText: string;
}

interface UseInsertionActionsParams {
  editorRef: React.RefObject<Editor | null>;
  insertMode: InsertMode;
  includeSourcesInInsertion: boolean;
  renderedSources: RenderedAgentContent | null;
  getActiveRenderedContent: () => RenderedAgentContent | null;
  onClose: () => void;
}

/**
 * Builds the editor-insertion payload from the active rendered content and
 * exposes the Insert/Replace/Add-to-bottom/Insert-at-top/Copy handlers that
 * apply it to the host document editor. Extracted from ResultsModal.tsx
 * verbatim (WP-5.2 split) — no behavior change.
 */
export function useInsertionActions({
  editorRef,
  insertMode,
  includeSourcesInInsertion,
  renderedSources,
  getActiveRenderedContent,
  onClose,
}: UseInsertionActionsParams) {
  const buildInsertionPayload = (): InsertionPayload | null => {
    const base = getActiveRenderedContent();
    if (!base) {
      return null;
    }

    const payload: InsertionPayload = {
      html: base.html,
      markdown: base.markdown,
      plainText: base.plainText,
    };

    if (includeSourcesInInsertion && renderedSources) {
      return {
        html: payload.html + renderedSources.html,
        markdown: `${payload.markdown}\n\n${renderedSources.markdown}`.trim(),
        plainText:
          `${payload.plainText}\n\n${renderedSources.plainText}`.trim(),
      };
    }

    return payload;
  };

  // Modal content insertion handlers
  const handleInsertContent = () => {
    const editor = editorRef.current;
    if (!editor) {
      return;
    }

    const payload = buildInsertionPayload();
    if (!payload) {
      return;
    }

    if (insertMode === "plain") {
      editor.chain().focus().insertContent(payload.plainText).run();
    } else if (insertMode === "markdown") {
      editor.chain().focus().insertContent(payload.markdown).run();
    } else {
      insertHtmlContent(editor, payload.html);
    }
    // Toast is handled in parent component
    onClose();
  };

  const handleReplaceContent = () => {
    const editor = editorRef.current;
    if (!editor) {
      return;
    }

    const payload = buildInsertionPayload();
    if (!payload) {
      return;
    }

    const { from, to, empty } = editor.state.selection;
    if (insertMode === "plain") {
      const text = payload.plainText;
      if (empty) {
        editor.chain().focus().insertContent(text).run();
      } else {
        editor.chain().focus().insertContentAt({ from, to }, text).run();
      }
    } else if (insertMode === "markdown") {
      const text = payload.markdown;
      if (empty) {
        editor.chain().focus().insertContent(text).run();
      } else {
        editor.chain().focus().insertContentAt({ from, to }, text).run();
      }
    } else if (empty) {
      insertHtmlContent(editor, payload.html);
    } else {
      insertHtmlContent(editor, payload.html, { from, to });
    }
    // Toast is handled in parent component
    onClose();
  };

  const handleAddContentToBottom = () => {
    const editor = editorRef.current;
    if (!editor) {
      return;
    }
    const payload = buildInsertionPayload();
    if (!payload) {
      return;
    }

    const endPos = editor.state.doc.content.size;
    if (insertMode === "plain") {
      const separator = editor.isEmpty ? "" : "\n\n";
      editor
        .chain()
        .focus()
        .insertContentAt(endPos, `${separator}${payload.plainText}`)
        .run();
    } else if (insertMode === "markdown") {
      const separator = editor.isEmpty ? "" : "\n\n";
      editor
        .chain()
        .focus()
        .insertContentAt(endPos, `${separator}${payload.markdown}`)
        .run();
    } else {
      const separator = editor.isEmpty ? "" : "<hr/>";
      insertHtmlContent(editor, `${separator}${payload.html}`, {
        from: endPos,
      });
    }
    // Toast is handled in parent component
    onClose();
  };

  // Special handler for inserting troubleshooting content at the top
  const handleInsertAtTop = () => {
    const editor = editorRef.current;
    if (!editor) {
      return;
    }
    const payload = buildInsertionPayload();
    if (!payload) {
      return;
    }

    if (insertMode === "plain") {
      editor
        .chain()
        .focus()
        .insertContentAt(0, `${payload.plainText}\n\n`)
        .run();
    } else if (insertMode === "markdown") {
      editor
        .chain()
        .focus()
        .insertContentAt(0, `${payload.markdown}\n\n`)
        .run();
    } else {
      insertHtmlContent(editor, `${payload.html}<hr/>`, { from: 0 });
    }

    // Toast is handled in parent component
    onClose();
  };

  const handleCopyPlain = () => {
    const payload = buildInsertionPayload();
    if (payload) {
      navigator.clipboard.writeText(payload.plainText);
    }
  };

  const handleCopyMarkdown = () => {
    const payload = buildInsertionPayload();
    if (payload) {
      navigator.clipboard.writeText(payload.markdown);
    }
  };

  return {
    buildInsertionPayload,
    handleInsertContent,
    handleReplaceContent,
    handleAddContentToBottom,
    handleInsertAtTop,
    handleCopyPlain,
    handleCopyMarkdown,
  };
}
