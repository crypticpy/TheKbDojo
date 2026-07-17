import React from "react";
import {
  Box,
  Input,
  VStack,
  HStack,
  Text,
  Button,
  Flex,
  Spacer,
  IconButton,
  Collapse,
  Icon,
  Alert,
  AlertIcon,
  CloseButton,
  useColorModeValue,
  Tooltip,
} from "@chakra-ui/react";
import {
  ChevronDownIcon,
  ChevronUpIcon,
  CheckCircleIcon,
  InfoIcon,
  ChevronRightIcon,
} from "@chakra-ui/icons";
import { RiSparklingLine, RiToolsFill } from "react-icons/ri";
import { FaFileCode } from "react-icons/fa";
import { AIInputPanelProps } from "../types";
import IncidentModeToggle from "./IncidentModeToggle";
import ExportMenu from "@/components/toolbar/ExportMenu";

const AIPanel: React.FC<AIInputPanelProps> = ({
  userPrompt,
  setUserPrompt,
  isLoading,
  error,
  setError,
  showAiPanel,
  setShowAiPanel,
  editorRef,
  isAmbient = false,
  onResearch,
  onFullDocumentReview,
  onAnalyzeLogs,
  submitting,
  isIncidentMode,
  toggleIncidentMode,
}) => {
  // Calculate colors based on theme and ambient mode
  const aiPanelBg = useColorModeValue(
    isAmbient ? "rgba(237, 242, 247, 0.7)" : "blue.50",
    isAmbient ? "rgba(26, 54, 93, 0.7)" : "blue.900",
  );
  const aiPanelBorder = useColorModeValue(
    isAmbient ? "rgba(160, 174, 192, 0.3)" : "blue.200",
    isAmbient ? "rgba(49, 130, 206, 0.3)" : "blue.700",
  );
  const errorAlertBg = useColorModeValue(
    isAmbient ? "rgba(254, 215, 215, 0.8)" : "red.50",
    isAmbient ? "rgba(92, 25, 25, 0.8)" : "red.900",
  );
  const errorAlertBorderColor = useColorModeValue("red.500", "red.300");
  const errorIconColor = useColorModeValue("red.500", "red.300");
  const errorCloseColor = useColorModeValue("red.600", "red.200");
  const errorCloseHoverBg = useColorModeValue(
    isAmbient ? "rgba(254, 178, 178, 0.3)" : "red.100",
    isAmbient ? "rgba(92, 25, 25, 0.5)" : "red.800",
  );
  const tooltipBg = useColorModeValue("gray.900", "gray.100");
  const tooltipColor = useColorModeValue("white", "gray.900");

  return (
    <Box
      p={3}
      bg={aiPanelBg}
      borderBottom="1px solid"
      borderColor={aiPanelBorder}
      position="sticky"
      top={0}
      zIndex="sticky"
      backdropFilter={isAmbient ? "blur(10px)" : "none"}
      transition="all 0.3s ease"
      boxShadow={isAmbient ? "0 4px 20px rgba(0, 0, 0, 0.1)" : "none"}
      role="region"
      aria-label="AI Assistant Panel"
    >
      <Flex align="center" mb={showAiPanel ? 3 : 0} transition="all 0.3s ease">
        <HStack spacing={2}>
          <Icon
            as={RiSparklingLine}
            w={5}
            h={5}
            color={useColorModeValue("blue.500", "blue.300")}
          />
          <Text
            fontWeight="semibold"
            fontSize="lg"
            color={useColorModeValue("blue.700", "blue.200")}
            letterSpacing="tight"
          >
            AI Assistant
          </Text>
        </HStack>
        <Spacer />
        {/* Export menu placed immediately to the left of Incident Mode */}
        <HStack spacing={2} align="center">
          <ExportMenu editorRef={editorRef} isDisabled={isLoading} />
          <IncidentModeToggle
            isIncidentMode={isIncidentMode}
            toggleIncidentMode={toggleIncidentMode}
            isDisabled={isLoading}
          />
        </HStack>
        <IconButton
          aria-label={showAiPanel ? "Hide AI Panel" : "Show AI Panel"}
          icon={showAiPanel ? <ChevronUpIcon /> : <ChevronDownIcon />}
          size="sm"
          variant="ghost"
          onClick={() => setShowAiPanel(!showAiPanel)}
          _hover={{ bg: useColorModeValue("blue.50", "blue.900") }}
          transition="all 0.2s"
        />
      </Flex>
      <Collapse in={showAiPanel} animateOpacity>
        <VStack spacing={4} align="stretch">
          <Input
            placeholder="Instruct the AI (e.g., 'Make selection concise', 'Research X')"
            value={userPrompt}
            onChange={(e) => setUserPrompt(e.target.value)}
            onFocus={(e) => {
              // Prevent losing selection in the editor when focusing this input
              e.preventDefault();
              e.stopPropagation();
            }}
            onMouseDown={(e) => {
              // Prevent losing selection in editor when clicking this input
              e.stopPropagation();
            }}
            size="md"
            isDisabled={isLoading}
            bg={useColorModeValue(
              isAmbient ? "rgba(255, 255, 255, 0.8)" : "white",
              isAmbient ? "rgba(45, 55, 72, 0.8)" : "gray.800",
            )}
            borderColor={useColorModeValue(
              isAmbient ? "rgba(226, 232, 240, 0.6)" : "gray.200",
              isAmbient ? "rgba(74, 85, 104, 0.6)" : "gray.600",
            )}
            _hover={{
              borderColor: useColorModeValue("brand.300", "brand.400"),
            }}
            _focus={{
              borderColor: useColorModeValue("brand.400", "brand.300"),
              boxShadow: `0 0 0 1px ${useColorModeValue(
                "brand.400",
                "brand.300",
              )}`,
            }}
            borderRadius="md"
            transition="all 0.2s"
          />
          <HStack spacing={2} wrap="wrap">
            <Tooltip
              label={
                <Box textAlign="left">
                  <Text fontWeight="semibold">Research Query</Text>
                  <Text fontSize="xs">
                    Run targeted web research with your prompt. Results stream
                    into the jobs panel with citations you can insert.
                  </Text>
                </Box>
              }
              placement="top"
              hasArrow
              bg={tooltipBg}
              color={tooltipColor}
              px={3}
              py={2}
              borderRadius="md"
              openDelay={150}
            >
              <Button
                onClick={onResearch}
                isDisabled={!userPrompt || isLoading}
                isLoading={submitting.has("standard-research")}
                loadingText="Starting…"
                colorScheme="green"
                size="sm"
                leftIcon={<InfoIcon />}
                _hover={{
                  bg: useColorModeValue("green.500", "green.600"),
                  transform: "translateY(-1px)",
                }}
                _active={{
                  bg: useColorModeValue("green.600", "green.700"),
                  transform: "translateY(0px)",
                }}
                boxShadow="sm"
              >
                Research Query
              </Button>
            </Tooltip>
            <Tooltip
              label={
                <Box textAlign="left">
                  <Text fontWeight="semibold">Review Document</Text>
                  <Text fontSize="xs">
                    Audit the full article for clarity, structure, and
                    formatting. Returns a formatted report you can merge back in
                    seconds.
                  </Text>
                </Box>
              }
              placement="top"
              hasArrow
              bg={tooltipBg}
              color={tooltipColor}
              px={3}
              py={2}
              borderRadius="md"
              openDelay={150}
            >
              <Button
                onClick={onFullDocumentReview}
                isDisabled={isLoading}
                isLoading={submitting.has("document-review")}
                loadingText="Starting…"
                colorScheme="orange"
                size="sm"
                leftIcon={<CheckCircleIcon />}
                _hover={{
                  bg: useColorModeValue("orange.500", "orange.600"),
                  transform: "translateY(-1px)",
                }}
                _active={{
                  bg: useColorModeValue("orange.600", "orange.700"),
                  transform: "translateY(0px)",
                }}
                boxShadow="sm"
              >
                Review Document
              </Button>
            </Tooltip>
            <Tooltip
              label={
                <Box textAlign="left">
                  <Text fontWeight="semibold">Analyze Logs</Text>
                  <Text fontSize="xs">
                    Launch the log analysis flow. Upload or paste logs; agents
                    segment huge files, surface issues, and compile remediation
                    guidance.
                  </Text>
                </Box>
              }
              placement="top"
              hasArrow
              bg={tooltipBg}
              color={tooltipColor}
              px={3}
              py={2}
              borderRadius="md"
              openDelay={150}
            >
              <Button
                onClick={onAnalyzeLogs}
                isDisabled={isLoading}
                colorScheme="purple"
                size="sm"
                _hover={{
                  bg: useColorModeValue("purple.500", "purple.600"),
                  transform: "translateY(-1px)",
                }}
                _active={{
                  bg: useColorModeValue("purple.600", "purple.700"),
                  transform: "translateY(0px)",
                }}
                boxShadow="sm"
              >
                Analyze Logs
              </Button>
            </Tooltip>
            <Tooltip
              label={
                <Box textAlign="left">
                  <Text fontWeight="semibold">Troubleshooting</Text>
                  <Text fontSize="xs">
                    Kick off the troubleshooting agent. It diagnoses the current
                    issue and assembles an actionable fix plan using the editor
                    context.
                  </Text>
                </Box>
              }
              placement="top"
              hasArrow
              bg={tooltipBg}
              color={tooltipColor}
              px={3}
              py={2}
              borderRadius="md"
              openDelay={150}
            >
              <Button
                onClick={() => {
                  // Trigger the troubleshooting event
                  const event = new CustomEvent("troubleshoot", {
                    bubbles: true,
                  });
                  document.dispatchEvent(event);
                }}
                isDisabled={isLoading}
                isLoading={submitting.has("deep-research")}
                loadingText="Starting…"
                colorScheme="teal"
                size="sm"
                leftIcon={<Icon as={RiToolsFill} />}
                _hover={{
                  bg: useColorModeValue("teal.500", "teal.600"),
                  transform: "translateY(-1px)",
                }}
                _active={{
                  bg: useColorModeValue("teal.600", "teal.700"),
                  transform: "translateY(0px)",
                }}
                boxShadow="sm"
              >
                Troubleshooting
              </Button>
            </Tooltip>
            <Tooltip
              label={
                <Box textAlign="left">
                  <Text fontWeight="semibold">Root Cause Analysis</Text>
                  <Text fontSize="xs">
                    Run a forensic investigation that charts causes, validation
                    steps, and follow-up tasks—ideal for complex production
                    incidents.
                  </Text>
                </Box>
              }
              placement="top"
              hasArrow
              bg={tooltipBg}
              color={tooltipColor}
              px={3}
              py={2}
              borderRadius="md"
              openDelay={150}
            >
              <Button
                onClick={() => {
                  // Trigger the root cause analysis event
                  const event = new CustomEvent("rootcause", { bubbles: true });
                  document.dispatchEvent(event);
                }}
                isDisabled={isLoading}
                isLoading={submitting.has("rootcause")}
                loadingText="Starting…"
                colorScheme="cyan"
                size="sm"
                leftIcon={<Icon as={RiToolsFill} />}
                _hover={{
                  bg: useColorModeValue("cyan.500", "cyan.600"),
                  transform: "translateY(-1px)",
                }}
                _active={{
                  bg: useColorModeValue("cyan.600", "cyan.700"),
                  transform: "translateY(0px)",
                }}
                boxShadow="sm"
              >
                Root Cause Analysis
              </Button>
            </Tooltip>
            <Tooltip
              label={
                <Box textAlign="left">
                  <Text fontWeight="semibold">KB-IT</Text>
                  <Text fontSize="xs">
                    Generate a ServiceNow KCS-ready knowledge base article with
                    structured sections and sourced references.
                  </Text>
                </Box>
              }
              placement="top"
              hasArrow
              bg={tooltipBg}
              color={tooltipColor}
              px={3}
              py={2}
              borderRadius="md"
              openDelay={150}
            >
              <Button
                onClick={() => {
                  // Trigger the KB-IT event
                  const event = new CustomEvent("kbit", { bubbles: true });
                  document.dispatchEvent(event);
                }}
                isDisabled={isLoading}
                isLoading={submitting.has("kbit")}
                loadingText="Starting…"
                colorScheme="purple"
                size="sm"
                leftIcon={<Icon as={FaFileCode} />}
                _hover={{
                  bg: useColorModeValue("purple.500", "purple.600"),
                  transform: "translateY(-1px)",
                }}
                _active={{
                  bg: useColorModeValue("purple.600", "purple.700"),
                  transform: "translateY(0px)",
                }}
                boxShadow="sm"
              >
                KB-IT
              </Button>
            </Tooltip>
          </HStack>
          {error && (
            <Alert
              status="error"
              variant="left-accent"
              mt={3}
              py={2}
              px={3}
              borderRadius="md"
              boxShadow="sm"
              bg={errorAlertBg}
              borderColor={errorAlertBorderColor}
              backdropFilter={isAmbient ? "blur(8px)" : "none"}
            >
              <AlertIcon boxSize="20px" color={errorIconColor} />
              <Box fontSize="sm" flex="1" fontWeight="medium">
                {error}
              </Box>
              <CloseButton
                size="sm"
                onClick={() => setError(null)}
                color={errorCloseColor}
                _hover={{
                  bg: errorCloseHoverBg,
                }}
              />
            </Alert>
          )}
        </VStack>
      </Collapse>
    </Box>
  );
};

export default AIPanel;
