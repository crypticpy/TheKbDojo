// src/components/toolbar/HistoryFormattingControls.tsx
import React from "react";
import { Editor } from "@tiptap/react";
import { IconButton, ButtonGroup, Divider } from "@chakra-ui/react";
import {
  FaBold,
  FaItalic,
  FaStrikethrough,
  FaUndo,
  FaRedo,
  FaHighlighter,
} from "react-icons/fa";
import { useToolbarButtonClick } from "./useToolbarButtonClick";
import { ToolbarTheme } from "./useToolbarTheme";

interface HistoryFormattingControlsProps {
  editor: Editor;
  isDark: boolean;
  theme: ToolbarTheme;
}

// Undo/Redo history controls plus the basic Bold/Italic/Strikethrough/Highlight
// text-mark toggles.
const HistoryFormattingControls: React.FC<HistoryFormattingControlsProps> = ({
  editor,
  isDark,
  theme,
}) => {
  const { handleButtonClick } = useToolbarButtonClick(editor, isDark);
  const {
    normalBgColor,
    hoverBgColor,
    iconColor,
    hoverIconColor,
    dividerColor,
    normalShadow,
    hoverShadow,
  } = theme;

  const isButtonActive = (type: string, attrs?: Record<string, any>) =>
    editor.isActive(type, attrs);

  return (
    <>
      <ButtonGroup
        size="sm"
        spacing={1}
        isAttached
        className="tiptap-button-group"
      >
        <IconButton
          aria-label="Undo"
          icon={<FaUndo />}
          onClick={handleButtonClick(
            () => editor.chain().focus().undo().run(),
            "undo",
          )}
          isDisabled={!editor.can().undo()}
          borderRadius="md"
          bg={normalBgColor}
          color={iconColor}
          boxShadow={normalShadow}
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
        />
        <IconButton
          aria-label="Redo"
          icon={<FaRedo />}
          onClick={handleButtonClick(
            () => editor.chain().focus().redo().run(),
            "redo",
          )}
          isDisabled={!editor.can().redo()}
          borderRadius="md"
          bg={normalBgColor}
          color={iconColor}
          boxShadow={normalShadow}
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
        />
      </ButtonGroup>

      <Divider
        orientation="vertical"
        height="24px"
        mx={1.5}
        borderColor={dividerColor}
        opacity={0.5}
      />

      <ButtonGroup
        size="sm"
        spacing={1}
        isAttached
        className="tiptap-button-group"
      >
        <IconButton
          aria-label="Bold"
          icon={<FaBold />}
          onClick={handleButtonClick(
            () => editor.chain().focus().toggleBold().run(),
            "bold",
          )}
          isActive={isButtonActive("bold")}
          bg={isButtonActive("bold") ? hoverBgColor : normalBgColor}
          color={isButtonActive("bold") ? hoverIconColor : iconColor}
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
          data-active={isButtonActive("bold") ? "true" : "false"}
        />
        <IconButton
          aria-label="Italic"
          icon={<FaItalic />}
          onClick={handleButtonClick(
            () => editor.chain().focus().toggleItalic().run(),
            "italic",
          )}
          isActive={isButtonActive("italic")}
          bg={isButtonActive("italic") ? hoverBgColor : normalBgColor}
          color={isButtonActive("italic") ? hoverIconColor : iconColor}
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
          data-active={isButtonActive("italic") ? "true" : "false"}
        />
        <IconButton
          aria-label="Strikethrough"
          icon={<FaStrikethrough />}
          onClick={handleButtonClick(
            () => editor.chain().focus().toggleStrike().run(),
            "strike",
          )}
          isActive={isButtonActive("strike")}
          bg={isButtonActive("strike") ? hoverBgColor : normalBgColor}
          color={isButtonActive("strike") ? hoverIconColor : iconColor}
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
          data-active={isButtonActive("strike") ? "true" : "false"}
        />
        <IconButton
          aria-label="Highlight"
          icon={<FaHighlighter />}
          onClick={handleButtonClick(
            () => editor.chain().focus().toggleHighlight().run(),
            "highlight",
          )}
          isActive={isButtonActive("highlight")}
          bg={isButtonActive("highlight") ? hoverBgColor : normalBgColor}
          color={isButtonActive("highlight") ? hoverIconColor : iconColor}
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
          data-active={isButtonActive("highlight") ? "true" : "false"}
        />
      </ButtonGroup>
    </>
  );
};

export default HistoryFormattingControls;
