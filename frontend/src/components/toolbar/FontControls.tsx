// src/components/toolbar/FontControls.tsx
import React from "react";
import { Editor } from "@tiptap/react";
import {
  IconButton,
  ButtonGroup,
  Menu,
  MenuButton,
  MenuList,
  MenuItem,
  Text,
  Box,
  HStack,
} from "@chakra-ui/react";
import { FaPalette, FaTextHeight } from "react-icons/fa";
import { ToolbarTheme } from "./useToolbarTheme";

interface FontControlsProps {
  editor: Editor;
  theme: ToolbarTheme;
}

// Font Size and Color Controls
const FontControls: React.FC<FontControlsProps> = ({ editor, theme }) => {
  const { normalBgColor, hoverBgColor, iconColor, hoverIconColor, normalShadow, hoverShadow } =
    theme;

  return (
    <ButtonGroup size="sm" spacing={1} className="tiptap-button-group">
      <Menu>
        <MenuButton
          as={IconButton}
          aria-label="Font Size"
          icon={<FaTextHeight />}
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
        />
        <MenuList>
          <MenuItem
            onClick={() =>
              editor
                .chain()
                .focus()
                .setMark("textStyle", { fontSize: "12px" })
                .run()
            }
          >
            Small (12px)
          </MenuItem>
          <MenuItem
            onClick={() =>
              editor
                .chain()
                .focus()
                .setMark("textStyle", { fontSize: "14px" })
                .run()
            }
          >
            Small+ (14px)
          </MenuItem>
          <MenuItem
            onClick={() =>
              editor
                .chain()
                .focus()
                .setMark("textStyle", { fontSize: "16px" })
                .run()
            }
          >
            Normal (16px)
          </MenuItem>
          <MenuItem
            onClick={() =>
              editor
                .chain()
                .focus()
                .setMark("textStyle", { fontSize: "18px" })
                .run()
            }
          >
            Medium (18px)
          </MenuItem>
          <MenuItem
            onClick={() =>
              editor
                .chain()
                .focus()
                .setMark("textStyle", { fontSize: "20px" })
                .run()
            }
          >
            Large (20px)
          </MenuItem>
          <MenuItem
            onClick={() =>
              editor
                .chain()
                .focus()
                .setMark("textStyle", { fontSize: "24px" })
                .run()
            }
          >
            X-Large (24px)
          </MenuItem>
          <MenuItem
            onClick={() =>
              editor
                .chain()
                .focus()
                .setMark("textStyle", { fontSize: "28px" })
                .run()
            }
          >
            XX-Large (28px)
          </MenuItem>
          <MenuItem
            onClick={() =>
              editor
                .chain()
                .focus()
                .setMark("textStyle", { fontSize: "32px" })
                .run()
            }
          >
            Huge (32px)
          </MenuItem>
          <MenuItem
            onClick={() =>
              editor.chain().focus().unsetMark("textStyle").run()
            }
          >
            Reset Size
          </MenuItem>
        </MenuList>
      </Menu>

      <Menu>
        <MenuButton
          as={IconButton}
          aria-label="Text Color"
          icon={<FaPalette />}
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
        />
        <MenuList>
          <MenuItem
            onClick={() => editor.chain().focus().setColor("#000000").run()}
          >
            <HStack>
              <Box w="16px" h="16px" bg="#000000" borderRadius="sm" />
              <Text>Black</Text>
            </HStack>
          </MenuItem>
          <MenuItem
            onClick={() => editor.chain().focus().setColor("#FF0000").run()}
          >
            <HStack>
              <Box w="16px" h="16px" bg="#FF0000" borderRadius="sm" />
              <Text>Red</Text>
            </HStack>
          </MenuItem>
          <MenuItem
            onClick={() => editor.chain().focus().setColor("#00AA00").run()}
          >
            <HStack>
              <Box w="16px" h="16px" bg="#00AA00" borderRadius="sm" />
              <Text>Green</Text>
            </HStack>
          </MenuItem>
          <MenuItem
            onClick={() => editor.chain().focus().setColor("#0000FF").run()}
          >
            <HStack>
              <Box w="16px" h="16px" bg="#0000FF" borderRadius="sm" />
              <Text>Blue</Text>
            </HStack>
          </MenuItem>
          <MenuItem
            onClick={() => editor.chain().focus().setColor("#FF8800").run()}
          >
            <HStack>
              <Box w="16px" h="16px" bg="#FF8800" borderRadius="sm" />
              <Text>Orange</Text>
            </HStack>
          </MenuItem>
          <MenuItem
            onClick={() => editor.chain().focus().setColor("#9900FF").run()}
          >
            <HStack>
              <Box w="16px" h="16px" bg="#9900FF" borderRadius="sm" />
              <Text>Purple</Text>
            </HStack>
          </MenuItem>
          <MenuItem
            onClick={() => editor.chain().focus().setColor("#FF00FF").run()}
          >
            <HStack>
              <Box w="16px" h="16px" bg="#FF00FF" borderRadius="sm" />
              <Text>Magenta</Text>
            </HStack>
          </MenuItem>
          <MenuItem
            onClick={() => editor.chain().focus().setColor("#666666").run()}
          >
            <HStack>
              <Box w="16px" h="16px" bg="#666666" borderRadius="sm" />
              <Text>Gray</Text>
            </HStack>
          </MenuItem>
          <MenuItem onClick={() => editor.chain().focus().unsetColor().run()}>
            Reset Color
          </MenuItem>
        </MenuList>
      </Menu>
    </ButtonGroup>
  );
};

export default FontControls;
