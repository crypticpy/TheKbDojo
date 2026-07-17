import React, { useState, useEffect } from "react";
import {
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalFooter,
  ModalBody,
  ModalCloseButton,
  FormControl,
  FormLabel,
  Input,
  Button,
  VStack,
  useToast,
} from "@chakra-ui/react";

interface LinkModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (attrs: { href: string; title?: string }) => void;
  initialHref?: string;
  initialTitle?: string;
}

const LinkModal: React.FC<LinkModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  initialHref = "",
  initialTitle = "",
}) => {
  const [href, setHref] = useState(initialHref);
  const [title, setTitle] = useState(initialTitle);
  const toast = useToast();

  // Reset state when modal opens with new initial values
  useEffect(() => {
    if (isOpen) {
      setHref(initialHref);
      setTitle(initialTitle);
    }
  }, [isOpen, initialHref, initialTitle]);

  const handleSubmit = () => {
    // Basic URL validation
    if (!href || !href.trim()) {
      toast({
        title: "URL Required",
        description: "Please enter a valid URL.",
        status: "error",
        duration: 3000,
        isClosable: true,
      });
      return;
    }

    // Simple check if it looks like a URL (can be improved)
    let finalHref = href.trim();
    if (
      !finalHref.startsWith("http://") &&
      !finalHref.startsWith("https://") &&
      !finalHref.startsWith("mailto:") &&
      !finalHref.startsWith("/")
    ) {
      // Assume https if no protocol is provided for external-looking links
      if (finalHref.includes(".")) {
        finalHref = `https://${finalHref}`;
      } else {
        toast({
          title: "Invalid URL",
          description:
            "Please enter a valid URL starting with http://, https://, mailto:, or /.",
          status: "error",
          duration: 4000,
          isClosable: true,
        });
        return;
      }
    }

    onSubmit({ href: finalHref, title: title.trim() || undefined });
    onClose(); // Close modal after submission
  };

  const handleRemove = () => {
    // Empty href signals the caller to unset the link mark
    onSubmit({ href: "" });
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} isCentered>
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>{initialHref ? "Edit Link" : "Insert Link"}</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <VStack spacing={4}>
            <FormControl isRequired>
              <FormLabel>URL</FormLabel>
              <Input
                placeholder="https://example.com"
                value={href}
                onChange={(e) => setHref(e.target.value)}
                autoFocus // Focus URL input on open
              />
            </FormControl>
            <FormControl>
              <FormLabel>Title (Optional)</FormLabel>
              <Input
                placeholder="Link title text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </FormControl>
          </VStack>
        </ModalBody>
        <ModalFooter>
          {initialHref && (
            <Button colorScheme="red" variant="ghost" mr="auto" onClick={handleRemove}>
              Remove
            </Button>
          )}
          <Button variant="ghost" mr={3} onClick={onClose}>
            Cancel
          </Button>
          <Button colorScheme="blue" onClick={handleSubmit}>
            {initialHref ? "Update" : "Insert"}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export default LinkModal;
