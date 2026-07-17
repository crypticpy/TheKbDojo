import React, { useState, useEffect, useRef } from "react";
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
  Tabs,
  TabList,
  TabPanels,
  Tab,
  TabPanel,
  Box,
  Text,
  Progress, // For upload progress indication
} from "@chakra-ui/react";

interface ImageModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (attrs: { src: string; alt?: string; title?: string }) => void;
  // Placeholder for upload function - will be implemented in Phase 4
  onUploadImage?: (file: File) => Promise<{ url: string } | null>;
}

const ImageModal: React.FC<ImageModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  onUploadImage,
}) => {
  const [src, setSrc] = useState("");
  const [alt, setAlt] = useState("");
  const [title, setTitle] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const toast = useToast();

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setSrc("");
      setAlt("");
      setTitle("");
      setSelectedFile(null);
      setIsUploading(false);
      setUploadError(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = ""; // Clear file input
      }
    }
  }, [isOpen]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      // Basic validation (e.g., type, size) - can be enhanced
      if (!file.type.startsWith("image/")) {
        toast({
          title: "Invalid File Type",
          description: "Please select an image file (e.g., PNG, JPG, GIF).",
          status: "error",
          duration: 3000,
          isClosable: true,
        });
        setSelectedFile(null);
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
        return;
      }
      // Add size validation if needed
      // const maxSize = 5 * 1024 * 1024; // 5MB example
      // if (file.size > maxSize) { ... }

      setSelectedFile(file);
      setUploadError(null); // Clear previous errors
      setSrc(""); // Clear URL input if a file is selected
      if (!alt.trim()) {
        setAlt(file.name.replace(/\.[^.]+$/, "")); // Default alt from filename
      }
    }
  };

  const handleUploadAndSubmit = async () => {
    if (!selectedFile || !onUploadImage) {
      return;
    }

    setIsUploading(true);
    setUploadError(null);
    try {
      const result = await onUploadImage(selectedFile);
      if (result?.url) {
        onSubmit({
          src: result.url,
          alt: alt.trim() || undefined,
          title: title.trim() || undefined,
        });
        onClose();
      } else {
        throw new Error("Upload failed or did not return a URL.");
      }
    } catch (error) {
      console.error("Image upload failed:", error);
      const errorMessage =
        error instanceof Error ? error.message : "Unknown upload error";
      setUploadError(`Upload failed: ${errorMessage}`);
      toast({
        title: "Upload Failed",
        description: errorMessage,
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleUrlSubmit = () => {
    if (!src || !src.trim()) {
      toast({
        title: "URL Required",
        description: "Please enter a valid image URL.",
        status: "error",
        duration: 3000,
        isClosable: true,
      });
      return;
    }
    // Basic check if it looks like a URL
    if (
      !src.startsWith("http://") &&
      !src.startsWith("https://") &&
      !src.startsWith("/")
    ) {
      toast({
        title: "Invalid URL",
        description:
          "Please enter a valid URL starting with http://, https://, or /.",
        status: "error",
        duration: 4000,
        isClosable: true,
      });
      return;
    }

    onSubmit({
      src: src.trim(),
      alt: alt.trim() || undefined,
      title: title.trim() || undefined,
    });
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} isCentered>
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>Insert Image</ModalHeader>
        <ModalCloseButton />
        <ModalBody pb={6}>
          <Tabs isFitted variant="enclosed">
            <TabList mb="1em">
              <Tab>From URL</Tab>
              <Tab isDisabled={!onUploadImage}>Upload File</Tab>{" "}
              {/* Disable if upload handler not provided */}
            </TabList>
            <TabPanels>
              {/* URL Panel */}
              <TabPanel p={0}>
                <VStack spacing={4}>
                  <FormControl isRequired>
                    <FormLabel>Image URL</FormLabel>
                    <Input
                      placeholder="https://example.com/image.jpg"
                      value={src}
                      onChange={(e) => {
                        setSrc(e.target.value);
                        setSelectedFile(null); // Clear file if URL is typed
                        if (fileInputRef.current) {
                          fileInputRef.current.value = "";
                        }
                      }}
                      autoFocus
                    />
                  </FormControl>
                  {/* Common Alt/Title fields */}
                  <FormControl>
                    <FormLabel>Alt Text (for accessibility)</FormLabel>
                    <Input
                      placeholder="Describe the image"
                      value={alt}
                      onChange={(e) => setAlt(e.target.value)}
                    />
                  </FormControl>
                  <FormControl>
                    <FormLabel>Title (Optional)</FormLabel>
                    <Input
                      placeholder="Image title attribute"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                    />
                  </FormControl>
                </VStack>
              </TabPanel>

              {/* Upload Panel */}
              <TabPanel p={0}>
                {onUploadImage ? (
                  <VStack spacing={4}>
                    <FormControl isRequired>
                      <FormLabel>Choose Image File</FormLabel>
                      <Input
                        type="file"
                        accept="image/*"
                        onChange={handleFileChange}
                        ref={fileInputRef}
                        p={1.5} // Adjust padding for file input
                        isDisabled={isUploading}
                      />
                    </FormControl>
                    {selectedFile && !isUploading && (
                      <Text fontSize="sm" color="gray.500">
                        Selected: {selectedFile.name} (
                        {(selectedFile.size / 1024).toFixed(1)} KB)
                      </Text>
                    )}
                    {isUploading && (
                      <Box w="100%">
                        <Progress size="xs" isIndeterminate />
                        <Text fontSize="sm" textAlign="center" mt={1}>
                          Uploading...
                        </Text>
                      </Box>
                    )}
                    {uploadError && (
                      <Text fontSize="sm" color="red.500">
                        {uploadError}
                      </Text>
                    )}
                    {/* Common Alt/Title fields */}
                    <FormControl>
                      <FormLabel>Alt Text (for accessibility)</FormLabel>
                      <Input
                        placeholder="Describe the image"
                        value={alt}
                        onChange={(e) => setAlt(e.target.value)}
                        isDisabled={isUploading}
                      />
                    </FormControl>
                    <FormControl>
                      <FormLabel>Title (Optional)</FormLabel>
                      <Input
                        placeholder="Image title attribute"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        isDisabled={isUploading}
                      />
                    </FormControl>
                  </VStack>
                ) : (
                  <Text color="gray.500">File upload is not configured.</Text>
                )}
              </TabPanel>
            </TabPanels>
          </Tabs>
        </ModalBody>

        <ModalFooter>
          <Button
            variant="ghost"
            mr={3}
            onClick={onClose}
            isDisabled={isUploading}
          >
            Cancel
          </Button>
          {/* Conditionally render submit button based on tab */}
          <Button
            colorScheme="blue"
            onClick={selectedFile ? handleUploadAndSubmit : handleUrlSubmit}
            isDisabled={(!src && !selectedFile) || isUploading}
            isLoading={isUploading}
          >
            Insert Image
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export default ImageModal;
