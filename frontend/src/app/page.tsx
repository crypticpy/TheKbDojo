// src/app/page.tsx
"use client";

import {
  Box,
  Container,
  Heading,
  VStack,
  useColorModeValue,
  Text,
  Flex,
  Icon,
  HStack,
  useColorMode,
  useToast,
  chakra,
  shouldForwardProp,
} from "@chakra-ui/react";
import { isValidMotionProp, motion } from "framer-motion";
import { Editor } from "@tiptap/react";
import { RiSwordFill, RiMoonClearFill, RiSunFill } from "react-icons/ri";
import { FaQuestionCircle, FaKeyboard, FaCog } from "react-icons/fa";
import { MdSnippetFolder, MdCached } from "react-icons/md";
import KBEditor from "@/components/KBEditor";
import ErrorBoundary from "../components/ErrorBoundary";
import SnippetsPanel from "@/components/KBEditor/components/SnippetsPanel";
import ShortcutsCheatSheet from "@/components/KBEditor/components/ShortcutsCheatSheet";
import SettingsModal from "@/components/KBEditor/components/SettingsModal";
import { clearAICache } from "@/components/KBEditor/utils/api";
import { useState, useEffect, useRef } from "react";

// Create a Chakra-wrapped motion.div that forwards motion props
const MotionBox = chakra(motion.div, {
  shouldForwardProp: (prop) =>
    typeof prop === "string" &&
    (isValidMotionProp(prop) || shouldForwardProp(prop)),
});

export default function HomePage() {
  const { colorMode, toggleColorMode } = useColorMode();
  const [isAmbient, setIsAmbient] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [snippetsOpen, setSnippetsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const editorRef = useRef<Editor | null>(null);
  const toast = useToast();

  // Toggle ambient mode (visual only)
  const toggleAmbient = () => setIsAmbient(!isAmbient);

  // Colors
  const bgColor = useColorModeValue(
    isAmbient ? "rgba(255, 255, 255, 0.8)" : "white",
    isAmbient ? "rgba(45, 55, 72, 0.7)" : "gray.800",
  );
  const borderColor = useColorModeValue(
    isAmbient ? "rgba(226, 232, 240, 0.5)" : "gray.200",
    isAmbient ? "rgba(74, 85, 104, 0.3)" : "gray.600",
  );
  const headerBg = useColorModeValue(
    isAmbient ? "rgba(255, 255, 255, 0.7)" : "rgba(255, 255, 255, 0.9)",
    isAmbient ? "rgba(26, 32, 44, 0.7)" : "rgba(26, 32, 44, 0.8)",
  );
  const logoColor1 = useColorModeValue("brand.500", "brand.300");
  const logoColor2 = useColorModeValue("purple.500", "purple.300");

  // Apply ambient mode class to body
  useEffect(() => {
    if (isAmbient) {
      document.body.classList.add("ambient");
    } else {
      document.body.classList.remove("ambient");
    }
    return () => {
      document.body.classList.remove("ambient");
    };
  }, [isAmbient]);

  return (
    <>
      {/* Skip navigation link for keyboard users */}
      <Box
        as="a"
        href="#main-editor"
        position="absolute"
        top="-40px"
        left="50%"
        transform="translateX(-50%)"
        bg="blue.600"
        color="white"
        px={4}
        py={2}
        borderRadius="md"
        _focus={{
          top: 2,
          zIndex: 2000,
        }}
        transition="top 0.2s"
        tabIndex={0}
      >
        Skip to main editor
      </Box>
      <Container maxW="container.lg" py={{ base: 4, md: 8 }}>
        <VStack spacing={{ base: 4, md: 6 }} align="stretch">
          {/* Modern glassy header card */}
          <MotionBox
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 } as any}
            borderRadius="xl"
            overflow="hidden"
            boxShadow="lg"
            bg={headerBg}
            backdropFilter="blur(10px)"
            borderWidth="1px"
            borderColor={borderColor}
          >
            <Flex
              direction="column"
              p={6}
              align="center"
              transition="all 0.3s ease"
            >
              <HStack spacing={2} mb={2}>
                <Icon as={RiSwordFill} w={8} h={8} color={logoColor1} />
                <Heading
                  as="h1"
                  size="xl"
                  fontWeight="bold"
                  letterSpacing="tight"
                  bgGradient={`linear(to-r, ${logoColor1}, ${logoColor2})`}
                  bgClip="text"
                  transition="all 0.3s ease"
                >
                  KB Dojo Editor
                </Heading>
              </HStack>

              <Text
                fontSize="md"
                color={useColorModeValue("gray.600", "gray.300")}
                textAlign="center"
                maxW="md"
                mb={4}
              >
                Your professional knowledge base editor with AI assistance
              </Text>

              {/* Mode toggles and Help Button */}
              <VStack spacing={3}>
                {/* Primary controls */}
                <HStack spacing={4}>
                  <Flex
                    as="button"
                    onClick={() => setShowHelp(true)}
                    align="center"
                    px={3}
                    py={1}
                    borderRadius="full"
                    bg={useColorModeValue("blue.100", "blue.700")}
                    color={useColorModeValue("blue.700", "blue.100")}
                    _hover={{ bg: useColorModeValue("blue.200", "blue.600") }}
                    transition="all 0.2s"
                    title="Get help with KB Dojo features"
                  >
                    <Icon as={FaQuestionCircle} mr={2} />
                    <Text fontSize="sm">Help</Text>
                  </Flex>

                  <Flex
                    as="button"
                    onClick={toggleColorMode}
                    align="center"
                    px={3}
                    py={1}
                    borderRadius="full"
                    bg={useColorModeValue("gray.100", "gray.700")}
                    color={useColorModeValue("gray.700", "gray.100")}
                    _hover={{ bg: useColorModeValue("gray.200", "gray.600") }}
                    transition="all 0.2s"
                  >
                    <Icon
                      as={colorMode === "light" ? RiMoonClearFill : RiSunFill}
                      mr={2}
                    />
                    <Text fontSize="sm">
                      {colorMode === "light" ? "Dark" : "Light"}
                    </Text>
                  </Flex>

                  <Flex
                    as="button"
                    onClick={toggleAmbient}
                    align="center"
                    px={3}
                    py={1}
                    borderRadius="full"
                    bg={
                      isAmbient
                        ? "ambient.primary"
                        : useColorModeValue("gray.100", "gray.700")
                    }
                    color={
                      isAmbient
                        ? "white"
                        : useColorModeValue("gray.700", "gray.100")
                    }
                    _hover={{
                      bg: isAmbient
                        ? "ambient.secondary"
                        : useColorModeValue("gray.200", "gray.600"),
                    }}
                    transition="all 0.2s"
                  >
                    <Icon as={RiMoonClearFill} mr={2} />
                    <Text fontSize="sm">
                      {isAmbient ? "Normal Mode" : "Ambient Mode"}
                    </Text>
                  </Flex>
                </HStack>

                {/* Secondary utility controls */}
                <HStack spacing={2}>
                  <Flex
                    as="button"
                    onClick={() => setSnippetsOpen(true)}
                    align="center"
                    px={2}
                    py={1}
                    borderRadius="md"
                    bg="transparent"
                    color={useColorModeValue("gray.600", "gray.400")}
                    _hover={{
                      bg: useColorModeValue("gray.100", "gray.700"),
                      color: useColorModeValue("gray.700", "gray.200"),
                    }}
                    transition="all 0.2s"
                    fontSize="sm"
                    title="Open saved snippets"
                  >
                    <Icon as={MdSnippetFolder} mr={1} boxSize={4} />
                    <Text fontSize="xs">Snippets</Text>
                  </Flex>

                  <Flex
                    as="button"
                    onClick={() => setShortcutsOpen(true)}
                    align="center"
                    px={2}
                    py={1}
                    borderRadius="md"
                    bg="transparent"
                    color={useColorModeValue("gray.600", "gray.400")}
                    _hover={{
                      bg: useColorModeValue("gray.100", "gray.700"),
                      color: useColorModeValue("gray.700", "gray.200"),
                    }}
                    transition="all 0.2s"
                    fontSize="sm"
                    title="Show keyboard shortcuts"
                  >
                    <Icon as={FaKeyboard} mr={1} boxSize={4} />
                    <Text fontSize="xs">Shortcuts</Text>
                  </Flex>

                  <Flex
                    as="button"
                    onClick={() => setSettingsOpen(true)}
                    align="center"
                    px={2}
                    py={1}
                    borderRadius="md"
                    bg="transparent"
                    color={useColorModeValue("gray.600", "gray.400")}
                    _hover={{
                      bg: useColorModeValue("gray.100", "gray.700"),
                      color: useColorModeValue("gray.700", "gray.200"),
                    }}
                    transition="all 0.2s"
                    fontSize="sm"
                    title="Open settings"
                  >
                    <Icon as={FaCog} mr={1} boxSize={4} />
                    <Text fontSize="xs">Settings</Text>
                  </Flex>

                  <Flex
                    as="button"
                    onClick={() => {
                      clearAICache();
                      toast({
                        title: "Cache cleared",
                        description: "AI response cache has been cleared",
                        status: "success",
                        duration: 2000,
                      });
                    }}
                    align="center"
                    px={2}
                    py={1}
                    borderRadius="md"
                    bg="transparent"
                    color={useColorModeValue("gray.600", "gray.400")}
                    _hover={{
                      bg: useColorModeValue("gray.100", "gray.700"),
                      color: useColorModeValue("gray.700", "gray.200"),
                    }}
                    transition="all 0.2s"
                    fontSize="sm"
                    title="Clear AI cache"
                  >
                    <Icon as={MdCached} mr={1} boxSize={4} />
                    <Text fontSize="xs">Clear Cache</Text>
                  </Flex>
                </HStack>
              </VStack>
            </Flex>
          </MotionBox>

          {/* Wrap editor in a card-like structure */}
          <MotionBox
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 } as any}
            borderWidth="1px"
            borderRadius="xl"
            borderColor={borderColor}
            bg={bgColor}
            boxShadow={isAmbient ? "lg" : "md"}
            overflow="hidden"
            backdropFilter={isAmbient ? "blur(8px)" : "none"}
            sx={{ transition: "all 0.3s ease" }}
          >
            <ErrorBoundary>
              <Box id="main-editor" tabIndex={-1}>
                <KBEditor
                  isAmbient={isAmbient}
                  showHelp={showHelp}
                  onHelpClose={() => setShowHelp(false)}
                  onSetSnippetsOpen={setSnippetsOpen}
                  onSetShortcutsOpen={setShortcutsOpen}
                  onSetSettingsOpen={setSettingsOpen}
                  ref={editorRef}
                />
              </Box>
            </ErrorBoundary>
          </MotionBox>

          <Box
            as="footer"
            textAlign="center"
            color={useColorModeValue("gray.500", "gray.400")}
            mt={6}
            fontSize="sm"
          >
            Powered by OpenAI Agents & Tiptap
          </Box>
        </VStack>
      </Container>

      {/* Global Modals */}
      <SnippetsPanel
        isOpen={snippetsOpen}
        onClose={() => setSnippetsOpen(false)}
        onInsert={(content) => {
          const editor = editorRef.current;
          if (!editor) {
            toast({
              title: "Open a document first",
              status: "warning",
              duration: 3000,
            });
            return;
          }
          editor.chain().focus().insertContent(content).run();
          setSnippetsOpen(false);
        }}
      />
      <ShortcutsCheatSheet
        isOpen={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />
      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
    </>
  );
}
