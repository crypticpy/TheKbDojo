// src/components/toolbar/TiptapToolbar.tsx
import React, { useState, useCallback } from "react";
import { Editor } from "@tiptap/react";
import { HStack, Divider, useDisclosure, useColorMode } from "@chakra-ui/react";
import { uploadImage } from "../KBEditor/utils/api";
import LinkModal from "../modals/LinkModal";
import ImageModal from "../modals/ImageModal";
import { useToolbarTheme } from "./useToolbarTheme";
import HistoryFormattingControls from "./HistoryFormattingControls";
import FontControls from "./FontControls";
import HeadingControls from "./HeadingControls";
import ListControls from "./ListControls";
import InsertControls from "./InsertControls";
import KcsBlockControls from "./KcsBlockControls";

interface ToolbarProps {
  editor: Editor | null;
  isAmbient?: boolean;
}

const TiptapToolbar: React.FC<ToolbarProps> = ({
  editor,
  isAmbient = false,
}) => {
  const { colorMode } = useColorMode();
  const isDark = colorMode === "dark";

  // Modal hooks
  const {
    isOpen: isLinkModalOpen,
    onOpen: linkModalOnOpen,
    onClose: linkModalOnClose,
    isOpen: isImageModalOpen,
    onOpen: imageModalOnOpen,
    onClose: imageModalOnClose,
  } = useDisclosure();

  // State for link editing
  const [currentLinkAttrs, setCurrentLinkAttrs] = useState<{
    href: string;
    title?: string;
  } | null>(null);

  // Theme colors
  const theme = useToolbarTheme(isAmbient);
  const { bg, borderColor, dividerColor } = theme;

  // --- Modal Handlers ---
  const handleOpenLinkModal = useCallback(() => {
    const existingAttrs = editor?.getAttributes("link");
    setCurrentLinkAttrs(
      existingAttrs
        ? { href: existingAttrs.href, title: existingAttrs.title }
        : null,
    );
    linkModalOnOpen();
  }, [editor, linkModalOnOpen]);

  const handleLinkSubmit = useCallback(
    (attrs: { href: string; title?: string }) => {
      if (!editor) {
        return;
      }
      if (attrs.href) {
        editor.chain().focus().extendMarkRange("link").setLink(attrs).run();
      } else {
        // If URL is empty, unset the link
        editor.chain().focus().extendMarkRange("link").unsetLink().run();
      }
    },
    [editor],
  );

  const handleOpenImageModal = useCallback(() => {
    // Could potentially get existing image attrs if needed for editing
    imageModalOnOpen();
  }, [imageModalOnOpen]);

  const handleImageSubmit = useCallback(
    (attrs: { src: string; alt?: string; title?: string }) => {
      if (editor && attrs.src) {
        editor.chain().focus().setImage(attrs).run();
      }
    },
    [editor],
  );

  // --- Placeholder Image Upload Handler ---
  const handleImageUploadPlaceholder = useCallback(
    async (file: File): Promise<{ url: string } | null> => {
      const result = await uploadImage(file);
      if (!result) {
        return null;
      }
      return result;
    },
    [],
  );

  if (!editor) {
    return null;
  }

  return (
    <>
      <HStack
        p={2}
        bg={bg}
        borderBottom="1px solid"
        borderColor={borderColor}
        spacing={1}
        wrap="wrap"
        backdropFilter={isAmbient ? "blur(8px)" : "none"}
        boxShadow={isAmbient ? "sm" : "none"}
        transition="all 0.2s ease"
        align="center"
        justify="flex-start"
        position="relative"
        zIndex={10}
        borderRadius="md"
        className="tiptap-main-toolbar"
      >
        <HistoryFormattingControls editor={editor} isDark={isDark} theme={theme} />

        <Divider
          orientation="vertical"
          height="24px"
          mx={1.5}
          borderColor={dividerColor}
          opacity={0.5}
        />

        <FontControls editor={editor} theme={theme} />

        <Divider
          orientation="vertical"
          height="24px"
          mx={1.5}
          borderColor={dividerColor}
          opacity={0.5}
        />

        <HeadingControls editor={editor} isDark={isDark} theme={theme} />

        <Divider
          orientation="vertical"
          height="24px"
          mx={1.5}
          borderColor={dividerColor}
          opacity={0.5}
        />

        <ListControls editor={editor} isDark={isDark} theme={theme} />

        <Divider
          orientation="vertical"
          height="24px"
          mx={1.5}
          borderColor={dividerColor}
          opacity={0.5}
        />

        <InsertControls
          editor={editor}
          isDark={isDark}
          theme={theme}
          onOpenLinkModal={handleOpenLinkModal}
          onOpenImageModal={handleOpenImageModal}
        />

        <Divider
          orientation="vertical"
          height="24px"
          mx={1.5}
          borderColor={dividerColor}
          opacity={0.5}
        />

        <KcsBlockControls editor={editor} isDark={isDark} theme={theme} />
      </HStack>

      {/* --- Modals --- */}
      <LinkModal
        isOpen={isLinkModalOpen}
        onClose={linkModalOnClose}
        onSubmit={handleLinkSubmit}
        initialHref={currentLinkAttrs?.href}
        initialTitle={currentLinkAttrs?.title}
      />
      <ImageModal
        isOpen={isImageModalOpen}
        onClose={imageModalOnClose}
        onSubmit={handleImageSubmit}
        onUploadImage={handleImageUploadPlaceholder}
      />
    </>
  );
};

export default TiptapToolbar;
