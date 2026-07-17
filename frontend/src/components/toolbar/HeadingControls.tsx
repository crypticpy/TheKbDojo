// src/components/toolbar/HeadingControls.tsx
import React from "react";
import { Editor } from "@tiptap/react";
import { IconButton, ButtonGroup } from "@chakra-ui/react";
import { FaHeading } from "react-icons/fa";
import { useToolbarButtonClick } from "./useToolbarButtonClick";
import { ToolbarTheme } from "./useToolbarTheme";

interface HeadingControlsProps {
  editor: Editor;
  isDark: boolean;
  theme: ToolbarTheme;
}

// Heading 1/2/3 toggles.
const HeadingControls: React.FC<HeadingControlsProps> = ({
  editor,
  isDark,
  theme,
}) => {
  const { handleButtonClick } = useToolbarButtonClick(editor, isDark);
  const { normalBgColor, hoverBgColor, iconColor, hoverIconColor, normalShadow, hoverShadow } =
    theme;

  const isButtonActive = (type: string, attrs?: Record<string, any>) =>
    editor.isActive(type, attrs);

  const handleHeadingToggle = (level: 1 | 2 | 3) => {
    editor.chain().focus().toggleHeading({ level }).run();
  };

  return (
    <ButtonGroup
      size="sm"
      spacing={1}
      isAttached
      className="tiptap-button-group"
    >
      <IconButton
        aria-label="Heading 1"
        icon={<FaHeading />}
        onClick={handleButtonClick(() => handleHeadingToggle(1), "h1")}
        isActive={isButtonActive("heading", { level: 1 })}
        bg={
          isButtonActive("heading", { level: 1 })
            ? hoverBgColor
            : normalBgColor
        }
        color={
          isButtonActive("heading", { level: 1 })
            ? hoverIconColor
            : iconColor
        }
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
        data-active={
          isButtonActive("heading", { level: 1 }) ? "true" : "false"
        }
      />
      <IconButton
        aria-label="Heading 2"
        icon={<FaHeading />}
        onClick={handleButtonClick(() => handleHeadingToggle(2), "h2")}
        isActive={isButtonActive("heading", { level: 2 })}
        bg={
          isButtonActive("heading", { level: 2 })
            ? hoverBgColor
            : normalBgColor
        }
        color={
          isButtonActive("heading", { level: 2 })
            ? hoverIconColor
            : iconColor
        }
        boxShadow={normalShadow}
        borderRadius="md"
        size="sm"
        width="28px"
        height="28px"
        minW="28px"
        fontSize="13px"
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
        data-active={
          isButtonActive("heading", { level: 2 }) ? "true" : "false"
        }
      />
      <IconButton
        aria-label="Heading 3"
        icon={<FaHeading />}
        onClick={handleButtonClick(() => handleHeadingToggle(3), "h3")}
        isActive={isButtonActive("heading", { level: 3 })}
        bg={
          isButtonActive("heading", { level: 3 })
            ? hoverBgColor
            : normalBgColor
        }
        color={
          isButtonActive("heading", { level: 3 })
            ? hoverIconColor
            : iconColor
        }
        boxShadow={normalShadow}
        borderRadius="md"
        size="sm"
        width="28px"
        height="28px"
        minW="28px"
        fontSize="12px"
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
        data-active={
          isButtonActive("heading", { level: 3 }) ? "true" : "false"
        }
      />
    </ButtonGroup>
  );
};

export default HeadingControls;
