import React from "react";
import {
  Button,
  ButtonGroup,
  Checkbox,
  Flex,
  Wrap,
  WrapItem,
  useColorModeValue,
} from "@chakra-ui/react";
import { Editor } from "@tiptap/react";
import { Source } from "../../types";

export type InsertMode = "html" | "markdown" | "plain";

interface InsertionControlsProps {
  onModalEditor: Editor | null;
  insertMode: InsertMode;
  setInsertMode: (mode: InsertMode) => void;
  isResearch: boolean;
  isTroubleshooting: boolean;
  handleInsertAtTop: () => void;
  handleInsertContent: () => void;
  handleReplaceContent: () => void;
  handleAddContentToBottom: () => void;
  onCopyPlain: () => void;
  onCopyMarkdown: () => void;
  modalSources: Source[];
  reviewedContent: unknown;
  includeSourcesInInsertion: boolean;
  setIncludeSourcesInInsertion: (include: boolean) => void;
  onClose: () => void;
}

/** ModalFooter content: insertion/editing controls, or a bare Close button. */
const InsertionControls: React.FC<InsertionControlsProps> = ({
  onModalEditor,
  insertMode,
  setInsertMode,
  isResearch,
  isTroubleshooting,
  handleInsertAtTop,
  handleInsertContent,
  handleReplaceContent,
  handleAddContentToBottom,
  onCopyPlain,
  onCopyMarkdown,
  modalSources,
  reviewedContent,
  includeSourcesInInsertion,
  setIncludeSourcesInInsertion,
  onClose,
}) => {
  if (!onModalEditor || onModalEditor.isEmpty) {
    return (
      <Flex width="100%" justify="flex-end">
        <Button variant="ghost" size="sm" onClick={onClose}>
          Close
        </Button>
      </Flex>
    );
  }

  return (
    <Wrap spacing={2} justify="flex-start" width="100%">
      {/* Insert mode selector */}
      <WrapItem>
        <ButtonGroup size="sm" isAttached variant="outline">
          <Button
            onClick={() => setInsertMode("html")}
            colorScheme={insertMode === "html" ? "blue" : undefined}
          >
            HTML
          </Button>
          <Button
            onClick={() => setInsertMode("markdown")}
            colorScheme={insertMode === "markdown" ? "blue" : undefined}
          >
            Markdown
          </Button>
          <Button
            onClick={() => setInsertMode("plain")}
            colorScheme={insertMode === "plain" ? "blue" : undefined}
          >
            Plain
          </Button>
        </ButtonGroup>
      </WrapItem>
      {/* Compact summary insert (top) */}
      {isResearch && (
        <WrapItem>
          <Button
            size="sm"
            colorScheme="blue"
            variant="outline"
            onClick={handleInsertAtTop}
          >
            Insert Summary at Top
          </Button>
        </WrapItem>
      )}
      {/* Troubleshooting-specific "Insert Above" button */}
      {isTroubleshooting && (
        <WrapItem>
          <Button
            size="sm"
            onClick={handleInsertAtTop}
            isDisabled={!onModalEditor || onModalEditor.isEmpty}
            colorScheme="teal"
            variant="outline"
          >
            Insert Solution Above
          </Button>
        </WrapItem>
      )}

      {/* Standard insertion options */}
      <WrapItem>
        <Button
          size="sm"
          onClick={handleInsertContent}
          isDisabled={!onModalEditor || onModalEditor.isEmpty}
          variant="outline"
        >
          Insert
        </Button>
      </WrapItem>

      <WrapItem>
        <Button
          size="sm"
          onClick={onCopyPlain}
          isDisabled={!onModalEditor || onModalEditor.isEmpty}
          variant="outline"
        >
          Copy Plain
        </Button>
      </WrapItem>

      <WrapItem>
        <Button
          size="sm"
          onClick={onCopyMarkdown}
          isDisabled={!onModalEditor || onModalEditor.isEmpty}
          variant="outline"
        >
          Copy Markdown
        </Button>
      </WrapItem>

      <WrapItem>
        <Button
          size="sm"
          onClick={handleReplaceContent}
          isDisabled={!onModalEditor || onModalEditor.isEmpty}
          variant="outline"
        >
          Replace
        </Button>
      </WrapItem>

      <WrapItem>
        <Button
          size="sm"
          onClick={handleAddContentToBottom}
          isDisabled={!onModalEditor || onModalEditor.isEmpty}
          variant="outline"
        >
          Add to Bottom
        </Button>
      </WrapItem>

      {/* Render Checkbox conditionally */}
      {modalSources.length > 0 &&
        !reviewedContent &&
        onModalEditor &&
        !onModalEditor.isEmpty && (
          <WrapItem>
            <Checkbox
              size="sm"
              isChecked={includeSourcesInInsertion}
              onChange={(e) =>
                setIncludeSourcesInInsertion(e.target.checked)
              }
              borderColor={useColorModeValue("gray.400", "gray.500")}
            >
              Include Sources ({modalSources.length})
            </Checkbox>
          </WrapItem>
        )}
    </Wrap>
  );
};

export default InsertionControls;
