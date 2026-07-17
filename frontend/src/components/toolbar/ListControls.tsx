// src/components/toolbar/ListControls.tsx
import React from "react";
import { Editor } from "@tiptap/react";
import { IconButton, ButtonGroup } from "@chakra-ui/react";
import { FaListUl, FaListOl, FaQuoteLeft } from "react-icons/fa";
import { useToolbarButtonClick } from "./useToolbarButtonClick";
import { ToolbarTheme } from "./useToolbarTheme";

interface ListControlsProps {
  editor: Editor;
  isDark: boolean;
  theme: ToolbarTheme;
}

// Bullet list, ordered list, and blockquote toggles.
const ListControls: React.FC<ListControlsProps> = ({
  editor,
  isDark,
  theme,
}) => {
  const { handleButtonClick } = useToolbarButtonClick(editor, isDark);
  const { normalBgColor, hoverBgColor, iconColor, hoverIconColor, normalShadow, hoverShadow } =
    theme;

  const isButtonActive = (type: string, attrs?: Record<string, any>) =>
    editor.isActive(type, attrs);

  return (
    <ButtonGroup
      size="sm"
      spacing={1}
      isAttached
      className="tiptap-button-group"
    >
      <IconButton
        aria-label="Bullet List"
        icon={<FaListUl />}
        onClick={handleButtonClick(
          () => editor.chain().focus().toggleBulletList().run(),
          "bullet-list",
        )}
        isActive={isButtonActive("bulletList")}
        bg={isButtonActive("bulletList") ? hoverBgColor : normalBgColor}
        color={isButtonActive("bulletList") ? hoverIconColor : iconColor}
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
        data-active={isButtonActive("bulletList") ? "true" : "false"}
      />
      <IconButton
        aria-label="Ordered List"
        icon={<FaListOl />}
        onClick={handleButtonClick(
          () => editor.chain().focus().toggleOrderedList().run(),
          "ordered-list",
        )}
        isActive={isButtonActive("orderedList")}
        bg={isButtonActive("orderedList") ? hoverBgColor : normalBgColor}
        color={isButtonActive("orderedList") ? hoverIconColor : iconColor}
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
        data-active={isButtonActive("orderedList") ? "true" : "false"}
      />
      <IconButton
        aria-label="Blockquote"
        icon={<FaQuoteLeft />}
        onClick={handleButtonClick(
          () => editor.chain().focus().toggleBlockquote().run(),
          "blockquote",
        )}
        isActive={isButtonActive("blockquote")}
        bg={isButtonActive("blockquote") ? hoverBgColor : normalBgColor}
        color={isButtonActive("blockquote") ? hoverIconColor : iconColor}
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
        data-active={isButtonActive("blockquote") ? "true" : "false"}
      />
    </ButtonGroup>
  );
};

export default ListControls;
