import { useState, useEffect } from "react";
import { useDisclosure } from "@chakra-ui/react";
import { Editor, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Highlight from "@tiptap/extension-highlight";
import Typography from "@tiptap/extension-typography";
import { AgentContent, Source, ImprovementVersion } from "../types";
import {
  normalizeAgentContent,
  renderAgentContent,
} from "../utils/agentContent";

interface UseModalEditorReturn {
  modalEditor: Editor | null;
  modalTitle: string;
  setModalTitle: (title: string) => void;
  modalContent: AgentContent | null;
  setModalContent: (content: AgentContent | string | null) => void;
  modalSources: Source[];
  setModalSources: (sources: Source[]) => void;
  reviewedContent: AgentContent | null;
  setReviewedContent: (content: AgentContent | string | null) => void;
  includeSourcesInInsertion: boolean;
  setIncludeSourcesInInsertion: (include: boolean) => void;
  isModalOpen: boolean;
  onModalOpen: () => void;
  onModalClose: () => void;
  formatSourcesForInsertion: (sources: Source[]) => string;
  // New improvement versions properties
  improvementVersions: ImprovementVersion[];
  setImprovementVersions: (versions: ImprovementVersion[]) => void;
  selectedVersionId: string;
  setSelectedVersionId: (id: string) => void;
  originalText: string;
  setOriginalText: (text: string) => void;
  handleVersionSelect: (versionId: string) => void;
}

export const useModalEditor = (): UseModalEditorReturn => {
  const [modalTitle, setModalTitle] = useState<string>("");
  const [modalContentState, setModalContentState] =
    useState<AgentContent | null>(null);
  const [modalSources, setModalSources] = useState<Source[]>([]);
  const [reviewedContentState, setReviewedContentState] =
    useState<AgentContent | null>(null);
  const [includeSourcesInInsertion, setIncludeSourcesInInsertion] =
    useState<boolean>(false);

  // New state for improvement versions
  const [improvementVersions, setImprovementVersions] = useState<
    ImprovementVersion[]
  >([]);
  const [selectedVersionId, setSelectedVersionId] = useState<string>("");
  const [originalText, setOriginalText] = useState<string>("");

  // Modal disclosure
  const {
    isOpen: isModalOpen,
    onOpen: onModalOpen,
    onClose: onModalClose,
  } = useDisclosure();

  // Modal Editor Setup
  const modalEditor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({ placeholder: "AI generated content..." }),
      Highlight,
      Typography,
    ],
    content: "", // Start empty, load content via useEffect
    editable: true,
    // Fix SSR issues by explicitly setting immediatelyRender to false
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: `prose dark:prose-invert max-w-none focus:outline-none tiptap-kb-editor modal-editor`,
      },
    },
    onUpdate: ({ editor }) => {
      // This ensures the editor content stays in sync
      console.log("Modal editor updated");
    },
    parseOptions: {
      preserveWhitespace: "full",
    },
  });

  // Update modal editor content when modalContent state changes (and modal is open)
  useEffect(() => {
    if (!modalEditor || modalEditor.isDestroyed) {
      return;
    }

    const rendered = modalContentState
      ? renderAgentContent(modalContentState)
      : null;

    if (isModalOpen) {
      const html = rendered?.html ?? "";
      if (html !== modalEditor.getHTML()) {
        setTimeout(() => {
          if (!modalEditor.isDestroyed) {
            modalEditor.commands.setContent(html, false);
          }
        }, 50);
      }
    } else if (!modalEditor.isEmpty) {
      modalEditor.commands.clearContent();
    }
  }, [modalContentState, modalEditor, isModalOpen]);

  // Handle version selection for improvement versions
  const handleVersionSelect = (versionId: string) => {
    setSelectedVersionId(versionId);

    // Find the selected version
    const selectedVersion = improvementVersions.find(
      (version) => version.version_id === versionId,
    );

    // Update the modal content with the selected version's text
    if (selectedVersion) {
      const normalized = normalizeAgentContent(selectedVersion.improved_text);
      setModalContent(normalized);

      if (modalEditor && !modalEditor.isDestroyed) {
        const rendered = renderAgentContent(normalized);
        modalEditor.commands.setContent(rendered.html, false);
      }
    }
  };

  // Destroy modal editor when component unmounts
  useEffect(() => {
    return () => {
      modalEditor?.destroy();
    };
  }, [modalEditor]);

  // Format sources for insertion
  const formatSourcesForInsertion = (sources: Source[]): string => {
    if (!sources || sources.length === 0) {
      return "";
    }

    // Ensure proper HTML structure for links within list items
    const sourceItems = sources
      .map((s) => {
        // Basic validation/sanitization for URL
        const url =
          s.url && (s.url.startsWith("http://") || s.url.startsWith("https://"))
            ? s.url
            : "#";
        const title = s.title || s.url || "Source";
        // Escape title to prevent potential HTML injection
        const escapedTitle = title.replace(/</g, "<").replace(/>/g, ">");
        return `<li><a href="${url}" target="_blank" rel="noopener noreferrer">${escapedTitle}</a></li>`;
      })
      .join("");

    return `<br/><h3>Sources</h3><ul>${sourceItems}</ul>`;
  };

  const setModalContent = (content: AgentContent | string | null) => {
    if (content === null) {
      setModalContentState(null);
      return;
    }
    setModalContentState(normalizeAgentContent(content));
  };

  const setReviewedContent = (content: AgentContent | string | null) => {
    if (content === null) {
      setReviewedContentState(null);
      return;
    }
    setReviewedContentState(normalizeAgentContent(content));
  };

  return {
    modalEditor,
    modalTitle,
    setModalTitle,
    modalContent: modalContentState,
    setModalContent,
    modalSources,
    setModalSources,
    reviewedContent: reviewedContentState,
    setReviewedContent,
    includeSourcesInInsertion,
    setIncludeSourcesInInsertion,
    isModalOpen,
    onModalOpen,
    onModalClose,
    formatSourcesForInsertion,
    // New improvement versions properties
    improvementVersions,
    setImprovementVersions,
    selectedVersionId,
    setSelectedVersionId,
    originalText,
    setOriginalText,
    handleVersionSelect,
  };
};
