import { Node, mergeAttributes } from "@tiptap/core";
import type { RawCommands, Editor } from "@tiptap/core"; // Import necessary types

// Extend the Tiptap Commands interface for type safety
declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    kcsNotice: {
      // Use a namespace matching the node or a logical group
      /** Command to set the KCS notice block */
      setKcsNotice: () => ReturnType;
      /** Command to toggle the KCS notice block */
      toggleKcsNotice: () => ReturnType;
      /** Command to unset the KCS notice block */
      unsetKcsNotice: () => ReturnType;
    };
  }
}

/**
 * KCSNoticeNode
 * Represents a custom block element for displaying KCS-style notices.
 * Renders as a div with a specific class for styling.
 */
const KCSNoticeNode = Node.create({
  name: "kcsNotice", // Unique name for the node
  group: "block", // Belongs to the block group
  content: "block+", // Can contain one or more block elements (like paragraphs)
  defining: true, // Ensures the node structure is preserved

  parseHTML() {
    return [
      {
        tag: "div.kb-notice-block", // How to recognize this node when parsing HTML
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    // How to render this node in the editor
    // Merge any passed attributes with the default class
    const finalAttributes = mergeAttributes(HTMLAttributes, {
      class: "kb-notice-block", // The class used for styling
    });

    // Renders as: <div class="kb-notice-block"><content></div>
    // The '0' represents where the node's content should be rendered.
    return ["div", finalAttributes, 0];
  },

  // Correctly typed addCommands method
  addCommands(): Partial<RawCommands> {
    return {
      setKcsNotice:
        () =>
        ({ commands }) => {
          return commands.wrapIn(this.name);
        },
      toggleKcsNotice:
        () =>
        ({ commands }) => {
          return commands.toggleWrap(this.name);
        },
      unsetKcsNotice:
        () =>
        ({ commands }) => {
          return commands.lift(this.name);
        },
    };
  },
});

export default KCSNoticeNode;
