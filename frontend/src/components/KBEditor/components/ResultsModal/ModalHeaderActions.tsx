import React from "react";
import { Button, HStack } from "@chakra-ui/react";
import { Editor } from "@tiptap/react";
import PublishArticleAction from "./PublishArticleAction";

interface ModalHeaderActionsProps {
  reviewedContent: unknown;
  modalTitle: string;
  onModalEditor: Editor | null;
  applyReviewedContent: () => void;
  isExportable: boolean;
  handleExportPDF: () => void;
  isExportingPDF: boolean;
  isKBIT: boolean;
  handleExportWord: () => void;
  isExportingWord: boolean;
  handleExportJSON: () => void;
  onRegenerate?: () => void | Promise<void>;
  getArticle: () => { title: string; html: string };
  contentKey: unknown;
}

const ModalHeaderActions: React.FC<ModalHeaderActionsProps> = ({
  reviewedContent,
  modalTitle,
  onModalEditor,
  applyReviewedContent,
  isExportable,
  handleExportPDF,
  isExportingPDF,
  isKBIT,
  handleExportWord,
  isExportingWord,
  handleExportJSON,
  onRegenerate,
  getArticle,
  contentKey,
}) => {
  return (
    <HStack spacing={2} flexWrap="wrap">
      {/* Apply Review button for document review */}
      {!!reviewedContent &&
        modalTitle === "Full Document Review" &&
        !!onModalEditor && (
          <Button
            colorScheme="blue"
            size="sm"
            onClick={applyReviewedContent}
            isDisabled={!onModalEditor || onModalEditor.isEmpty}
          >
            Apply Review
          </Button>
        )}

      {/* Export options */}
      {isExportable && (
        <>
          <Button
            size="sm"
            onClick={handleExportPDF}
            colorScheme="purple"
            variant="outline"
            isLoading={isExportingPDF}
            loadingText="Exporting..."
          >
            Export PDF
          </Button>
          {isKBIT && (
            <Button
              size="sm"
              onClick={handleExportWord}
              isLoading={isExportingWord}
              loadingText="Exporting..."
              colorScheme="green"
              variant="outline"
            >
              Export Word
            </Button>
          )}
          <Button
            size="sm"
            onClick={handleExportJSON}
            colorScheme="gray"
            variant="outline"
          >
            Export JSON
          </Button>
        </>
      )}

      {/* Regenerate button */}
      {onRegenerate && (
        <Button size="sm" onClick={onRegenerate} variant="outline">
          Regenerate
        </Button>
      )}

      {/* Publish to ServiceNow (KB-IT output only) */}
      {isKBIT && (
        <PublishArticleAction getArticle={getArticle} contentKey={contentKey} />
      )}
    </HStack>
  );
};

export default ModalHeaderActions;
