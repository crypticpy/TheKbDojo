import React, { useEffect, useMemo, useState } from "react";
import {
  Box,
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalCloseButton,
  ModalBody,
  ModalFooter,
  Button,
  VStack,
  HStack,
  Textarea,
  Input,
  Text,
  IconButton,
  useToast,
  Tag,
  Wrap,
  WrapItem,
} from "@chakra-ui/react";
import { DeleteIcon, CopyIcon, DownloadIcon } from "@chakra-ui/icons";

interface Snippet {
  id: string;
  title: string;
  content: string;
  createdAt: number;
  tags?: string[];
}

interface SnippetsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onInsert: (content: string) => void;
}

const STORAGE_KEY = "kb_snippets_v1";

const SnippetsPanel: React.FC<SnippetsPanelProps> = ({
  isOpen,
  onClose,
  onInsert,
}) => {
  const [snippets, setSnippets] = useState<Snippet[]>([]);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [tagInput, setTagInput] = useState("");
  const [search, setSearch] = useState("");
  const toast = useToast();

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setSnippets(JSON.parse(raw));
    } catch {}
  }, []);

  const persist = (data: Snippet[]) => {
    setSnippets(data);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {}
  };

  const addSnippet = () => {
    if (!content.trim()) {
      toast({ title: "Content required", status: "warning", duration: 2000 });
      return;
    }
    const tags = tagInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const s: Snippet = {
      id: String(Date.now()),
      title: title.trim() || "Snippet",
      content,
      createdAt: Date.now(),
      tags,
    };
    persist([s, ...snippets]);
    setTitle("");
    setContent("");
    setTagInput("");
    toast({ title: "Saved", status: "success", duration: 1200 });
  };

  const remove = (id: string) => {
    persist(snippets.filter((s) => s.id !== id));
  };
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: "Copied", status: "success", duration: 1200 });
    } catch {}
  };

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return snippets;
    return snippets.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.content.toLowerCase().includes(q) ||
        (s.tags || []).some((t) => t.toLowerCase().includes(q)),
    );
  }, [search, snippets]);

  const exportJSON = () => {
    const blob = new Blob([JSON.stringify(snippets, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "snippets.json";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importJSON = async (file: File) => {
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (Array.isArray(data)) {
        persist(data);
        toast({ title: "Imported", status: "success", duration: 1500 });
      } else {
        toast({ title: "Invalid file", status: "error", duration: 2000 });
      }
    } catch {
      toast({ title: "Import failed", status: "error", duration: 2000 });
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="xl">
      <ModalOverlay />
      <ModalContent maxW="800px">
        <ModalHeader>Snippets</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <VStack align="stretch" spacing={4}>
            {/* Create new snippet section */}
            <VStack align="stretch" spacing={3}>
              <HStack>
                <Input
                  placeholder="Title (optional)"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  flex={1}
                />
                <Input
                  placeholder="Tags (comma-separated)"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  flex={1}
                />
              </HStack>
              <Textarea
                placeholder="Content to save as snippet"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                minH="120px"
                resize="vertical"
              />
              <Button
                onClick={addSnippet}
                colorScheme="blue"
                alignSelf="flex-start"
              >
                Save Snippet
              </Button>
            </VStack>

            <Box h="1px" bg="gray.300" />

            {/* Search and import/export section */}
            <VStack align="stretch" spacing={3}>
              <Input
                placeholder="Search snippets..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <HStack>
                <Button as="label" size="sm" variant="outline" cursor="pointer">
                  Choose File
                  <Input
                    type="file"
                    accept="application/json"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) importJSON(f);
                    }}
                    display="none"
                  />
                </Button>
                <Button
                  onClick={exportJSON}
                  leftIcon={<DownloadIcon />}
                  size="sm"
                  variant="outline"
                >
                  Export JSON
                </Button>
              </HStack>
            </VStack>

            <Box h="1px" bg="gray.300" />
            {/* Snippets list */}
            <Box maxH="400px" overflowY="auto">
              <VStack align="stretch" spacing={3}>
                {filtered.length === 0 && (
                  <Text color="gray.500" textAlign="center" py={4}>
                    No snippets found.
                  </Text>
                )}
                {filtered.map((s) => (
                  <Box
                    key={s.id}
                    p={3}
                    borderWidth="1px"
                    borderRadius="md"
                    bg="gray.50"
                    _dark={{ bg: "gray.700" }}
                  >
                    <HStack justify="space-between" mb={2}>
                      <Text fontWeight="semibold" fontSize="md">
                        {s.title}
                      </Text>
                      <HStack spacing={1}>
                        <IconButton
                          aria-label="Copy"
                          size="sm"
                          variant="ghost"
                          icon={<CopyIcon />}
                          onClick={() => copy(s.content)}
                        />
                        <IconButton
                          aria-label="Delete"
                          size="sm"
                          variant="ghost"
                          colorScheme="red"
                          icon={<DeleteIcon />}
                          onClick={() => remove(s.id)}
                        />
                      </HStack>
                    </HStack>
                    {s.tags && s.tags.length > 0 && (
                      <Wrap mb={2} spacing={1}>
                        {s.tags.map((tag) => (
                          <WrapItem key={tag}>
                            <Tag size="sm" colorScheme="blue">
                              {tag}
                            </Tag>
                          </WrapItem>
                        ))}
                      </Wrap>
                    )}
                    <Text
                      whiteSpace="pre-wrap"
                      fontSize="sm"
                      mb={2}
                      noOfLines={3}
                      color="gray.600"
                      _dark={{ color: "gray.300" }}
                    >
                      {s.content}
                    </Text>
                    <Button
                      size="sm"
                      onClick={() => onInsert(s.content)}
                      colorScheme="teal"
                      variant="outline"
                    >
                      Insert into Editor
                    </Button>
                  </Box>
                ))}
              </VStack>
            </Box>
          </VStack>
        </ModalBody>
        <ModalFooter>
          <Button onClick={onClose} variant="ghost">
            Close
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export default SnippetsPanel;
