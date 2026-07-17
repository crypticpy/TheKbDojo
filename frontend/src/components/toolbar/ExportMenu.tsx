// src/components/toolbar/ExportMenu.tsx
"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Menu,
  MenuButton,
  MenuItem,
  Button,
  MenuList,
  useColorModeValue,
  Tooltip,
  Box,
  Text,
  VisuallyHidden,
} from "@chakra-ui/react";
import { FaDownload, FaFileAlt, FaFileWord, FaCode } from "react-icons/fa";
import type { Editor } from "@tiptap/react";
import {
  exportAsHTML,
  exportAsMarkdown,
  exportAsText,
  exportAsDocx,
} from "../../lib/exporters";

interface ExportMenuProps {
  editorRef: React.RefObject<Editor | null>;
  isDisabled?: boolean;
}

const ExportMenu: React.FC<ExportMenuProps> = ({ editorRef, isDisabled }) => {
  const btnHover = useColorModeValue("blue.50", "blue.900");
  const tooltipBg = useColorModeValue("gray.900", "gray.100");
  const tooltipColor = useColorModeValue("white", "gray.900");
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const handleExportMarkdown = useCallback(() => {
    exportAsMarkdown(editorRef.current || null);
  }, [editorRef]);

  const handleExportText = useCallback(() => {
    exportAsText(editorRef.current || null);
  }, [editorRef]);

  const handleExportDocx = useCallback(() => {
    exportAsDocx(editorRef.current || null);
  }, [editorRef]);

  const handleExportHTML = useCallback(() => {
    exportAsHTML(editorRef.current || null);
  }, [editorRef]);

  useEffect(() => {
    if (!isHovered && isOpen) {
      const timer = setTimeout(() => setIsOpen(false), 150);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [isHovered, isOpen]);

  return (
    <Menu
      isLazy
      closeOnSelect
      closeOnBlur
      isOpen={isOpen}
      onClose={() => {
        setIsOpen(false);
        setIsHovered(false);
        btnRef.current?.blur();
      }}
      placement="bottom"
    >
      <Tooltip
        label={
          <Box textAlign="left">
            <Text fontWeight="semibold">Export</Text>
            <Text fontSize="xs">
              Download this document as Markdown, Word, HTML, or plain text.
              Hover to choose a format.
            </Text>
          </Box>
        }
        placement="top"
        hasArrow
        isOpen={isHovered}
        bg={tooltipBg}
        color={tooltipColor}
        px={3}
        py={2}
        borderRadius="md"
        openDelay={150}
      >
        <MenuButton
          as={Button}
          ref={btnRef}
          size="sm"
          leftIcon={<FaDownload aria-hidden="true" />}
          aria-label="Export menu"
          aria-haspopup="menu"
          title="Export current document"
          variant="outline"
          isDisabled={isDisabled}
          onMouseEnter={() => {
            if (isDisabled) return;
            setIsHovered(true);
            setIsOpen(true);
          }}
          onMouseLeave={() => setIsHovered(false)}
          _hover={{
            boxShadow: "0 0 0 2px var(--chakra-colors-purple-400)",
            bg: btnHover,
          }}
          _focus={{ boxShadow: "none", outline: "none" }}
          _active={{ boxShadow: "none", outline: "none", transform: "none" }}
          _expanded={{
            boxShadow: "0 0 0 2px var(--chakra-colors-purple-400)",
            bg: btnHover,
          }}
          _focusVisible={{
            boxShadow: "0 0 0 2px var(--chakra-colors-purple-400)",
          }}
        >
          <VisuallyHidden>Export</VisuallyHidden>
          Export
        </MenuButton>
      </Tooltip>
      <MenuList
        zIndex={1000}
        aria-label="Export options"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        <MenuItem
          icon={<FaCode aria-hidden="true" />}
          onClick={handleExportMarkdown}
          aria-label="Export as Markdown"
        >
          Export as Markdown (.md)
        </MenuItem>
        <MenuItem
          icon={<FaFileAlt aria-hidden="true" />}
          onClick={handleExportText}
          aria-label="Export as Text"
        >
          Export as Text (.txt)
        </MenuItem>
        <MenuItem
          icon={<FaFileWord aria-hidden="true" />}
          onClick={handleExportDocx}
          aria-label="Export as Word"
        >
          Export as Word (.docx)
        </MenuItem>
        <MenuItem
          icon={<FaCode aria-hidden="true" />}
          onClick={handleExportHTML}
          aria-label="Export as HTML"
        >
          Export as HTML (.html)
        </MenuItem>
      </MenuList>
    </Menu>
  );
};

export default ExportMenu;
