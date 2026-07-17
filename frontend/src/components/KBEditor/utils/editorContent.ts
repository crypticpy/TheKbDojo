import { Editor, JSONContent } from "@tiptap/react";
import { DOMParser as ProseMirrorDOMParser } from "@tiptap/pm/model";

export const htmlToJSONContent = (
  editor: Editor,
  html: string,
): JSONContent | JSONContent[] | null => {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return null;
  }

  const container = document.createElement("div");
  container.innerHTML = html;

  try {
    const parser = ProseMirrorDOMParser.fromSchema(editor.schema);
    const parsed = parser.parse(container, {
      preserveWhitespace: "full",
    });
    const json = parsed.toJSON();
    if (Array.isArray(json.content)) {
      return json.content as JSONContent[];
    }
    return json as JSONContent;
  } catch (error) {
    console.warn("Failed to convert HTML to ProseMirror JSON", error);
    return null;
  }
};

export const insertHtmlContent = (
  editor: Editor,
  html: string,
  position?: { from?: number; to?: number },
): boolean => {
  const contentJSON = htmlToJSONContent(editor, html);
  const chain = editor.chain().focus();

  try {
    if (contentJSON) {
      if (
        position &&
        position.from !== undefined &&
        position.to !== undefined
      ) {
        chain
          .insertContentAt(
            { from: position.from, to: position.to },
            contentJSON,
          )
          .run();
        return true;
      }
      if (position && position.from !== undefined) {
        chain.insertContentAt(position.from, contentJSON).run();
        return true;
      }

      chain.insertContent(contentJSON).run();
      return true;
    }
  } catch (error) {
    console.warn("Failed to insert ProseMirror JSON content", error);
  }

  // Fallback to HTML insertion if JSON conversion failed
  if (position && position.from !== undefined && position.to !== undefined) {
    chain.insertContentAt({ from: position.from, to: position.to }, html).run();
    return true;
  }
  if (position && position.from !== undefined) {
    chain.insertContentAt(position.from, html).run();
    return true;
  }

  chain.insertContent(html).run();
  return true;
};
