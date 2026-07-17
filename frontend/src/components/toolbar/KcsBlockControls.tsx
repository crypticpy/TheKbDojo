// src/components/toolbar/KcsBlockControls.tsx
import React from "react";
import { Editor } from "@tiptap/react";
import { IconButton, ButtonGroup } from "@chakra-ui/react";
import {
  FaStickyNote,
  FaExclamationTriangle,
  FaInfoCircle,
} from "react-icons/fa";
import { useToolbarButtonClick } from "./useToolbarButtonClick";
import { ToolbarTheme } from "./useToolbarTheme";

interface KcsBlockControlsProps {
  editor: Editor;
  isDark: boolean;
  theme: ToolbarTheme;
}

// Insert Note / Warning / Notice KCS block controls.
const KcsBlockControls: React.FC<KcsBlockControlsProps> = ({
  editor,
  isDark,
  theme,
}) => {
  const { handleButtonClick } = useToolbarButtonClick(editor, isDark);
  const { normalBgColor, hoverBgColor, iconColor, hoverIconColor, normalShadow, hoverShadow } =
    theme;

  const isButtonActive = (type: string, attrs?: Record<string, any>) =>
    editor.isActive(type, attrs);

  const handleInsertNote = () => {
    if (editor) {
      const { from, to, empty } = editor.state.selection;

      if (!empty) {
        const content = editor.state.doc.textBetween(from, to);
        editor
          .chain()
          .focus()
          .deleteSelection()
          .insertContent({
            type: "kcsNote",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: content }],
              },
            ],
          })
          .run();
      } else {
        editor
          .chain()
          .focus()
          .insertContent({
            type: "kcsNote",
            content: [{ type: "paragraph" }],
          })
          .run();
      }
    }
  };

  const handleInsertWarning = () => {
    if (editor) {
      const { from, to, empty } = editor.state.selection;

      if (!empty) {
        const content = editor.state.doc.textBetween(from, to);
        editor
          .chain()
          .focus()
          .deleteSelection()
          .insertContent({
            type: "kcsWarning",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: content }],
              },
            ],
          })
          .run();
      } else {
        editor
          .chain()
          .focus()
          .insertContent({
            type: "kcsWarning",
            content: [{ type: "paragraph" }],
          })
          .run();
      }
    }
  };

  const handleInsertNotice = () => {
    if (editor) {
      const { from, to, empty } = editor.state.selection;

      if (!empty) {
        const content = editor.state.doc.textBetween(from, to);
        editor
          .chain()
          .focus()
          .deleteSelection()
          .insertContent({
            type: "kcsNotice",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: content }],
              },
            ],
          })
          .run();
      } else {
        editor
          .chain()
          .focus()
          .insertContent({
            type: "kcsNotice",
            content: [{ type: "paragraph" }],
          })
          .run();
      }
    }
  };

  return (
    <ButtonGroup
      size="sm"
      spacing={1}
      isAttached
      className="tiptap-button-group"
    >
      <IconButton
        aria-label="Insert Note Block"
        icon={<FaStickyNote />}
        onClick={handleButtonClick(handleInsertNote, "note")}
        isActive={isButtonActive("kcsNote")}
        bg={isButtonActive("kcsNote") ? hoverBgColor : normalBgColor}
        color={isButtonActive("kcsNote") ? hoverIconColor : iconColor}
        boxShadow={normalShadow}
        borderRadius="md"
        size="sm"
        width="28px"
        height="28px"
        minW="28px"
        fontSize="14px"
        _hover={{
          bg: hoverBgColor,
          color: hoverIconColor,
          boxShadow: hoverShadow,
          transform: "translateY(-1px)",
        }}
        _active={{
          transform: "translateY(0px)",
        }}
        transition="all 0.15s ease"
        overflow="hidden"
        data-active={isButtonActive("kcsNote") ? "true" : "false"}
      />
      <IconButton
        aria-label="Insert Warning Block"
        icon={<FaExclamationTriangle />}
        onClick={handleButtonClick(handleInsertWarning, "warning")}
        isActive={isButtonActive("kcsWarning")}
        bg={isButtonActive("kcsWarning") ? hoverBgColor : normalBgColor}
        color={isButtonActive("kcsWarning") ? hoverIconColor : iconColor}
        boxShadow={normalShadow}
        borderRadius="md"
        size="sm"
        width="28px"
        height="28px"
        minW="28px"
        fontSize="14px"
        _hover={{
          bg: hoverBgColor,
          color: hoverIconColor,
          boxShadow: hoverShadow,
          transform: "translateY(-1px)",
        }}
        _active={{
          transform: "translateY(0px)",
        }}
        transition="all 0.15s ease"
        overflow="hidden"
        data-active={isButtonActive("kcsWarning") ? "true" : "false"}
      />
      <IconButton
        aria-label="Insert Notice Block"
        icon={<FaInfoCircle />}
        onClick={handleButtonClick(handleInsertNotice, "notice")}
        isActive={isButtonActive("kcsNotice")}
        bg={isButtonActive("kcsNotice") ? hoverBgColor : normalBgColor}
        color={isButtonActive("kcsNotice") ? hoverIconColor : iconColor}
        boxShadow={normalShadow}
        borderRadius="md"
        size="sm"
        width="28px"
        height="28px"
        minW="28px"
        fontSize="14px"
        _hover={{
          bg: hoverBgColor,
          color: hoverIconColor,
          boxShadow: hoverShadow,
          transform: "translateY(-1px)",
        }}
        _active={{
          transform: "translateY(0px)",
        }}
        transition="all 0.15s ease"
        overflow="hidden"
        data-active={isButtonActive("kcsNotice") ? "true" : "false"}
      />
    </ButtonGroup>
  );
};

export default KcsBlockControls;
