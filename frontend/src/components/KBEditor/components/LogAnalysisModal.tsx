import React, { useState, useMemo } from "react";
import {
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  ModalCloseButton,
  Button,
  Text,
  VStack,
  HStack,
  Textarea,
  Input,
  Box,
  Divider,
  useColorModeValue,
  Alert,
  AlertIcon,
  AlertDescription,
} from "@chakra-ui/react";

interface LogAnalysisModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultPrompt?: string;
  onSubmit: (payload: {
    logText: string;
    prompt: string;
    fileName?: string;
  }) => Promise<void>;
}

const MAX_PREVIEW_LINES = 40;
const ESTIMATED_CHARS_PER_TOKEN = 4;
const CHUNK_CHAR_TARGET = 20000;
const LARGE_LOG_CHAR_THRESHOLD = 200000;
const LARGE_LOG_TOKEN_THRESHOLD = 50000;
const LARGE_LOG_LINE_THRESHOLD = 2000;

const LogAnalysisModal: React.FC<LogAnalysisModalProps> = ({
  isOpen,
  onClose,
  defaultPrompt,
  onSubmit,
}) => {
  const [fileName, setFileName] = useState<string>("");
  const [fileSize, setFileSize] = useState<number>(0);
  const [logPayload, setLogPayload] = useState<string>("");
  const [manualLogText, setManualLogText] = useState<string>("");
  const [logSource, setLogSource] = useState<"upload" | "manual" | null>(null);
  const [prompt, setPrompt] = useState<string>(
    defaultPrompt ||
      "Identify critical errors, summarize impact, and suggest remediation or next troubleshooting steps.",
  );
  const [error, setError] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const onFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    setError("");
    const file = event.target.files?.[0];
    if (!file) {
      setLogPayload(manualLogText);
      setLogSource(manualLogText ? "manual" : null);
      setFileName("");
      setFileSize(0);
      return;
    }

    if (!file.type.startsWith("text") && !file.name.endsWith(".log")) {
      setError(
        "Unsupported file type. Please upload a plain text or .log file.",
      );
      return;
    }

    setFileName(file.name);
    setFileSize(file.size);

    try {
      const reader = new FileReader();
      const content = await new Promise<string>((resolve, reject) => {
        reader.onerror = () => reject(new Error("Failed to read log file"));
        reader.onload = () => resolve(String(reader.result || ""));
        reader.readAsText(file);
      });
      setLogPayload(content);
      setManualLogText("");
      setLogSource("upload");
    } catch (err: any) {
      setError(err?.message || "Unable to read file");
    }
  };

  const { previewText, totalLines } = useMemo(() => {
    if (!logPayload) {
      return { previewText: "", totalLines: 0 };
    }

    const previewLines: string[] = [];
    let currentLine = "";
    let total = 0;
    let hasCharsInCurrentLine = false;

    const pushLine = () => {
      total += 1;
      if (previewLines.length < MAX_PREVIEW_LINES) {
        previewLines.push(currentLine);
      }
      currentLine = "";
      hasCharsInCurrentLine = false;
    };

    for (let i = 0; i < logPayload.length; i += 1) {
      const char = logPayload[i];
      if (char === "\r") {
        continue;
      }
      if (char === "\n") {
        pushLine();
        continue;
      }

      hasCharsInCurrentLine = true;
      if (previewLines.length < MAX_PREVIEW_LINES) {
        currentLine += char;
      }
    }

    if (
      hasCharsInCurrentLine ||
      (logPayload && logPayload[logPayload.length - 1] !== "\n")
    ) {
      pushLine();
    }

    return { previewText: previewLines.join("\n"), totalLines: total };
  }, [logPayload]);

  const estimatedTokens = useMemo(() => {
    if (!logPayload) return 0;
    return Math.round(logPayload.length / ESTIMATED_CHARS_PER_TOKEN);
  }, [logPayload]);

  const estimatedChunks = useMemo(() => {
    if (!logPayload) return 0;
    return Math.max(1, Math.ceil(logPayload.length / CHUNK_CHAR_TARGET));
  }, [logPayload]);

  const isLargeLog = useMemo(() => {
    if (!logPayload) return false;
    return (
      logPayload.length > LARGE_LOG_CHAR_THRESHOLD ||
      estimatedTokens > LARGE_LOG_TOKEN_THRESHOLD ||
      totalLines > LARGE_LOG_LINE_THRESHOLD
    );
  }, [estimatedTokens, logPayload, totalLines]);

  const handleClearFile = () => {
    setFileName("");
    setFileSize(0);
    if (manualLogText) {
      setLogPayload(manualLogText);
      setLogSource("manual");
      return;
    }
    setLogPayload("");
    setLogSource(null);
  };

  const handleSubmit = async () => {
    if (!logPayload.trim()) {
      setError("Please upload a log file or paste log content.");
      return;
    }

    setIsSubmitting(true);
    setError("");
    try {
      await onSubmit({ logText: logPayload, prompt, fileName });
      setLogPayload("");
      setManualLogText("");
      setLogSource(null);
      setFileName("");
      setFileSize(0);
      setIsSubmitting(false);
      onClose();
    } catch (err: any) {
      setError(err?.message || "Failed to start log analysis");
      setIsSubmitting(false);
    }
  };

  const infoBg = useColorModeValue("blue.50", "blue.900");
  const infoBorder = useColorModeValue("blue.200", "blue.600");

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !isSubmitting && onClose()}
      size="4xl"
      scrollBehavior="inside"
    >
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>Analyze Logs with AI</ModalHeader>
        <ModalCloseButton disabled={isSubmitting} />
        <ModalBody>
          <VStack spacing={4} align="stretch">
            <Alert
              background={infoBg}
              borderColor={infoBorder}
              borderWidth="1px"
              status="info"
            >
              <AlertIcon />
              <AlertDescription>
                We&apos;ll review the uploaded logs, investigate the most
                critical issues, run web research on each, and return a
                troubleshooting guide.
              </AlertDescription>
            </Alert>
            <VStack spacing={3} align="stretch">
              <Text fontWeight="medium">Log file</Text>
              <Input
                type="file"
                accept=".log,.txt,.out,.json,.gz"
                onChange={onFileChange}
                disabled={isSubmitting}
              />
              {fileName && (
                <HStack spacing={3} align="center">
                  <Text fontSize="sm" color="gray.500">
                    {fileName} ({(fileSize / (1024 * 1024)).toFixed(2)} MB)
                  </Text>
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={handleClearFile}
                    isDisabled={isSubmitting}
                  >
                    Remove file
                  </Button>
                </HStack>
              )}
              <Textarea
                placeholder="Or paste logs here..."
                value={manualLogText}
                onChange={(e) => {
                  const value = e.target.value;
                  setManualLogText(value);
                  setLogPayload(value);
                  setLogSource(value ? "manual" : null);
                }}
                isDisabled={isSubmitting || logSource === "upload"}
                rows={8}
              />
              {logSource === "upload" && (
                <Text fontSize="xs" color="gray.500">
                  Remove the uploaded file to paste different log content.
                </Text>
              )}
            </VStack>
            <Divider />
            <VStack spacing={3} align="stretch">
              <Text fontWeight="medium">Focus prompt (optional)</Text>
              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                isDisabled={isSubmitting}
                rows={3}
              />
            </VStack>
            {logPayload && (
              <Box
                borderWidth="1px"
                borderRadius="md"
                p={3}
                bg={useColorModeValue("gray.50", "gray.700")}
                maxH="220px"
                overflowY="auto"
              >
                <Text fontSize="sm" fontWeight="semibold" mb={2}>
                  Preview (first {MAX_PREVIEW_LINES} lines)
                </Text>
                {isLargeLog && (
                  <Text fontSize="xs" color="gray.500" mb={2}>
                    Large file detected. Only the initial portion is shown here
                    for performance.
                  </Text>
                )}
                <Box
                  as="pre"
                  fontFamily="mono"
                  fontSize="sm"
                  whiteSpace="pre-wrap"
                >
                  {previewText || "<empty>"}
                </Box>
              </Box>
            )}
            {error && (
              <Alert status="error">
                <AlertIcon />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
          </VStack>
        </ModalBody>
        <ModalFooter>
          <HStack
            w="100%"
            justify="space-between"
            alignItems="center"
            spacing={4}
            flexWrap="wrap"
          >
            {logPayload && (
              <HStack
                spacing={4}
                fontSize="sm"
                color="gray.500"
                flex="1 1 auto"
              >
                <Text>
                  Estimated tokens: ~{estimatedTokens.toLocaleString()}
                </Text>
                <Text>Segments to analyze: {estimatedChunks}</Text>
                <Text>Total lines: {totalLines.toLocaleString()}</Text>
              </HStack>
            )}
            <HStack spacing={3} justify="flex-end">
              <Button
                variant="ghost"
                onClick={onClose}
                isDisabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button
                colorScheme="blue"
                onClick={handleSubmit}
                isLoading={isSubmitting}
                loadingText="Starting analysis"
              >
                Start Analysis
              </Button>
            </HStack>
          </HStack>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export default LogAnalysisModal;
