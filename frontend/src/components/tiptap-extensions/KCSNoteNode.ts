import { Node, mergeAttributes } from "@tiptap/core";
import type { RawCommands, Editor } from "@tiptap/core"; // Import necessary types (Removed NodeType)

// Extend the Tiptap Commands interface for type safety
declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    kcsNote: {
      // Use a namespace matching the node or a logical group
      /** Command to set the KCS note block */
      setKcsNote: () => ReturnType;
      /** Command to toggle the KCS note block */
      toggleKcsNote: () => ReturnType;
      /** Command to unset the KCS note block */
      unsetKcsNote: () => ReturnType;
    };
  }
}

/**
 * KCSNoteNode
 * Represents a custom block element for displaying KCS-style notes.
 * Renders as a div with a specific class for styling.
 */
const KCSNoteNode = Node.create({
  name: "kcsNote", // Unique name for the node
  group: "block", // Belongs to the block group
  content: "block+", // Can contain one or more block elements (like paragraphs)
  defining: true, // Ensures the node structure is preserved

  parseHTML() {
    return [
      {
        tag: "div.kb-note-block", // How to recognize this node when parsing HTML
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    // How to render this node in the editor
    // Merge any passed attributes with the default class
    const finalAttributes = mergeAttributes(HTMLAttributes, {
      class: "kb-note-block", // The class used for styling
    });

    // Renders as: <div class="kb-note-block"><content></div>
    // The '0' represents where the node's content should be rendered.
    return ["div", finalAttributes, 0];
  },

  // Correctly typed addCommands method
  addCommands(): Partial<RawCommands> {
    return {
      setKcsNote:
        () =>
        ({ commands }) => {
          return commands.wrapIn(this.name);
        },
      toggleKcsNote:
        () =>
        ({ commands }) => {
          return commands.toggleWrap(this.name);
        },
      unsetKcsNote:
        () =>
        ({ commands }) => {
          return commands.lift(this.name);
        },
    };
  },
});

export default KCSNoteNode;
