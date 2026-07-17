import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import MermaidNodeView from "./MermaidNodeView";

export interface MermaidOptions {
  HTMLAttributes: Record<string, any>;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    mermaid: {
      /**
       * Insert a mermaid diagram
       */
      setMermaid: (content: string) => ReturnType;
    };
  }
}

export const Mermaid = Node.create<MermaidOptions>({
  name: "mermaid",
  group: "block",
  content: "text*",
  marks: "",
  code: true,
  defining: true,

  addOptions() {
    return {
      HTMLAttributes: {
        class: "mermaid-diagram",
      },
    };
  },

  addAttributes() {
    return {
      "data-diagram": {
        default: "",
        parseHTML: (element) => element.getAttribute("data-diagram") || "",
        renderHTML: (attributes) => {
          return { "data-diagram": attributes["data-diagram"] };
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: "div.mermaid-diagram",
      },
      {
        tag: "pre.mermaid",
        preserveWhitespace: "full",
      },
      {
        tag: 'div[data-type="mermaid"]',
      },
      {
        tag: "div[data-diagram]",
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, {
        "data-type": "mermaid",
      }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MermaidNodeView);
  },

  addCommands() {
    return {
      setMermaid:
        (content: string) =>
        ({ commands }) => {
          return commands.insertContent({
            type: this.name,
            attrs: { "data-diagram": content },
          });
        },
    };
  },
});

export default Mermaid;
