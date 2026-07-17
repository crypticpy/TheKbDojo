// src/components/toolbar/InsertControls.tsx
import React from "react";
import { Editor } from "@tiptap/react";
import {
  IconButton,
  ButtonGroup,
  Divider,
  Menu,
  MenuButton,
  MenuList,
  MenuItem,
} from "@chakra-ui/react";
import {
  FaLink,
  FaImage,
  FaTable,
  FaColumns,
  FaTrashAlt,
  FaGripLines,
  FaGripLinesVertical,
} from "react-icons/fa";
import { createRippleEffect } from "./rippleEffect";
import { useToolbarButtonClick } from "./useToolbarButtonClick";
import { ToolbarTheme } from "./useToolbarTheme";

interface InsertControlsProps {
  editor: Editor;
  isDark: boolean;
  theme: ToolbarTheme;
  onOpenLinkModal: () => void;
  onOpenImageModal: () => void;
}

// Link, Image, and Table insertion + table editing controls.
const InsertControls: React.FC<InsertControlsProps> = ({
  editor,
  isDark,
  theme,
  onOpenLinkModal,
  onOpenImageModal,
}) => {
  const { handleButtonClick } = useToolbarButtonClick(editor, isDark);
  const { normalBgColor, hoverBgColor, iconColor, hoverIconColor, normalShadow, hoverShadow } =
    theme;

  const isButtonActive = (type: string, attrs?: Record<string, any>) =>
    editor.isActive(type, attrs);

  const handleInsertTable = () => {
    if (editor) {
      editor
        .chain()
        .focus()
        .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
        .run();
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
        aria-label="Insert Link"
        icon={<FaLink />}
        onClick={handleButtonClick(onOpenLinkModal, "link")}
        isActive={isButtonActive("link")}
        bg={isButtonActive("link") ? hoverBgColor : normalBgColor}
        color={isButtonActive("link") ? hoverIconColor : iconColor}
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
        data-active={isButtonActive("link") ? "true" : "false"}
      />
      <IconButton
        aria-label="Insert Image"
        icon={<FaImage />}
        onClick={handleButtonClick(onOpenImageModal, "image")}
        bg={normalBgColor}
        color={iconColor}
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
      />

      <Menu isLazy closeOnSelect={false}>
        <MenuButton
          as={IconButton}
          aria-label="Table Options"
          icon={<FaTable />}
          isActive={isButtonActive("table")}
          bg={isButtonActive("table") ? hoverBgColor : normalBgColor}
          color={isButtonActive("table") ? hoverIconColor : iconColor}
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
          data-active={isButtonActive("table") ? "true" : "false"}
          onClick={(e: React.MouseEvent<HTMLButtonElement>) => {
            createRippleEffect(e, isDark);
          }}
        />
        <MenuList
          minWidth="180px"
          zIndex={100}
          borderRadius="md"
          overflow="hidden"
          p={1}
          boxShadow="lg"
        >
          <MenuItem
            icon={<FaTable />}
            onClick={handleInsertTable}
            isDisabled={!editor?.can().insertTable()}
            fontWeight="medium"
            borderRadius="md"
            px={3}
            py={2}
            _hover={{
              bg: "blue.50",
            }}
          >
            Insert Table (3x3)
          </MenuItem>
          <Divider my={1} />
          <MenuItem
            icon={<FaColumns style={{ transform: "rotate(90deg)" }} />}
            onClick={() => editor?.chain().focus().addRowAfter().run()}
            isDisabled={!editor?.can().addRowAfter()}
            fontWeight="medium"
            borderRadius="md"
            px={3}
            py={2}
            _hover={{
              bg: "blue.50",
            }}
          >
            Add Row After
          </MenuItem>
          <MenuItem
            icon={<FaColumns />}
            onClick={() => editor?.chain().focus().addColumnAfter().run()}
            isDisabled={!editor?.can().addColumnAfter()}
            fontWeight="medium"
            borderRadius="md"
            px={3}
            py={2}
            _hover={{
              bg: "blue.50",
            }}
          >
            Add Column After
          </MenuItem>
          <Divider my={1} />
          <MenuItem
            icon={<FaTrashAlt />}
            onClick={() => editor?.chain().focus().deleteRow().run()}
            isDisabled={!editor?.can().deleteRow()}
            fontWeight="medium"
            borderRadius="md"
            px={3}
            py={2}
            _hover={{
              bg: "blue.50",
            }}
          >
            Delete Row
          </MenuItem>
          <MenuItem
            icon={<FaTrashAlt style={{ transform: "rotate(90deg)" }} />}
            onClick={() => editor?.chain().focus().deleteColumn().run()}
            isDisabled={!editor?.can().deleteColumn()}
            fontWeight="medium"
            borderRadius="md"
            px={3}
            py={2}
            _hover={{
              bg: "blue.50",
            }}
          >
            Delete Column
          </MenuItem>
          <MenuItem
            icon={<FaTrashAlt />}
            onClick={() => editor?.chain().focus().deleteTable().run()}
            isDisabled={!editor?.can().deleteTable()}
            fontWeight="medium"
            borderRadius="md"
            px={3}
            py={2}
            _hover={{
              bg: "blue.50",
            }}
            color="red.500"
          >
            Delete Table
          </MenuItem>
          <Divider my={1} />
          <MenuItem
            icon={<FaGripLines />}
            onClick={() => editor?.chain().focus().mergeCells().run()}
            isDisabled={!editor?.can().mergeCells()}
            fontWeight="medium"
            borderRadius="md"
            px={3}
            py={2}
            _hover={{
              bg: "blue.50",
            }}
          >
            Merge Cells
          </MenuItem>
          <MenuItem
            icon={<FaGripLinesVertical />}
            onClick={() => editor?.chain().focus().splitCell().run()}
            isDisabled={!editor?.can().splitCell()}
            fontWeight="medium"
            borderRadius="md"
            px={3}
            py={2}
            _hover={{
              bg: "blue.50",
            }}
          >
            Split Cell
          </MenuItem>
          <MenuItem
            onClick={() => editor?.chain().focus().toggleHeaderRow().run()}
            isDisabled={!editor?.can().toggleHeaderRow()}
            fontWeight="medium"
            borderRadius="md"
            px={3}
            py={2}
            _hover={{
              bg: "blue.50",
            }}
          >
            Toggle Header Row
          </MenuItem>
        </MenuList>
      </Menu>
    </ButtonGroup>
  );
};

export default InsertControls;
