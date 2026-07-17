// KBEditor/components/ResearchJobs/ResearchJobItem.tsx
import React, { useCallback, useState, useEffect } from "react";
import {
  Box,
  Text,
  Badge,
  Stack,
  Button,
  Progress,
  useColorMode,
  Flex,
  Collapse,
  IconButton,
  Spinner,
  Skeleton,
} from "@chakra-ui/react";
import { ResearchJob, ResearchJobItemProps } from "../../types";
import { useSearchQueryDisplay } from "../../hooks/useSearchQueryDisplay";
import SearchQueryDisplay from "./SearchQueryDisplay";

// Define animation in CSS-in-JS format for Chakra UI
const cssAnimations = {
  fadeIn: {
    from: { opacity: 0, transform: "translateY(10px)" },
    to: { opacity: 1, transform: "translateY(0)" },
  },
  pulse: {
    "0%": { opacity: 0.6, transform: "scale(0.98)" },
    "50%": { opacity: 1, transform: "scale(1)" },
    "100%": { opacity: 0.6, transform: "scale(0.98)" },
  },
  shimmer: {
    "0%": { backgroundPosition: "-1000px 0" },
    "100%": { backgroundPosition: "1000px 0" },
  },
};

const ResearchJobItem: React.FC<ResearchJobItemProps> = ({
  job,
  onViewResults,
  onJobsPanelClose,
  onCancel,
  onDismiss,
}) => {
  // Get color mode from context
  const { colorMode } = useColorMode();
  const isDark = colorMode === "dark";

  const isJobLoading = [
    "queued",
    "connected",
    "planning",
    "searching",
    "synthesizing",
    "disconnected",
  ].includes(job.status);

  const isDisconnected = job.status === "disconnected";
  const isTerminal = [
    "completed",
    "failed",
    "error",
    "cancelled",
    "interrupted",
  ].includes(job.status);

  // State for collapsible search queries section
  const [showSearchQueries, setShowSearchQueries] = useState<boolean>(true);

  // Use controlled display for search queries
  const { displayQueries, currentPhase } = useSearchQueryDisplay({
    actualQueries: job.search_queries,
    rootCauseJobId: job.job_id,
    isJobActive: ["queued", "planning", "searching", "synthesizing"].includes(
      job.status,
    ),
  });

  // Determine job type using job.jobType
  const { jobType } = job; // Get jobType from the job object
  const isTroubleshooting =
    jobType === "deep-research" && job.query?.startsWith("Troubleshoot"); // Example: if troubleshooting is a specific deep research
  const isRootCauseAnalysis = jobType === "rootcause";
  const isKBIT = jobType === "kbit";
  const isStandardResearch = jobType === "standard-research";
  const isDeepResearch = jobType === "deep-research" && !isTroubleshooting; // Avoid double-badging if troubleshooting is a subset
  const isImprove = jobType === "improve" || jobType === "async-improve";
  const isDualImprove =
    jobType === "dual-improve" || jobType === "async-dual-improve";

  const isDocumentReview = jobType === "document-review";

  // Override status for improve jobs - they should show "processing" for any non-final status
  const effectiveStatus = isDisconnected
    ? "disconnected"
    : (isImprove || isDualImprove) && !isTerminal
      ? "processing"
      : job.status === "connected"
        ? "processing"
        : job.status;

  // Generate status color based on job status
  const getStatusColor = (
    status: ResearchJob["status"] | "processing" | "disconnected",
  ): string => {
    switch (status) {
      case "completed":
        return "green";
      case "failed":
        return "red";
      case "cancelled":
        return "gray";
      case "interrupted":
        return "orange";
      case "searching":
        return "blue";
      case "planning":
        return "purple";
      case "synthesizing":
        return "orange";
      case "processing":
      case "connected":
        return "blue";
      case "disconnected":
        return "yellow";
      case "queued":
      default:
        return "gray";
    }
  };

  // Get human-readable phase name
  const getPhaseLabel = (
    status: ResearchJob["status"] | "processing" | "disconnected",
    progress: string,
  ): string => {
    // Check if progress contains search count information
    const searchMatch = progress.match(/Searching (\d+)\/(\d+)/);

    switch (status) {
      case "planning":
        return "Phase 1: Breaking Down Problem";
      case "searching":
        return searchMatch
          ? `Phase 2: Searching (${searchMatch[1]}/${searchMatch[2]})`
          : "Phase 2: Searching";
      case "synthesizing":
        return "Phase 3: Analyzing Results";
      case "completed":
        return "Complete";
      case "failed":
        return "Failed";
      case "cancelled":
        return "Cancelled";
      case "interrupted":
        return "Interrupted — please rerun";
      case "processing":
      case "connected":
        return "Processing";
      case "disconnected":
        return "Reconnecting...";
      default:
        return "Initializing";
    }
  };

  const handleViewResults = useCallback(() => {
    if (job.result) {
      onViewResults(job);
    }
  }, [job, onViewResults]);

  // Direct color assignments based on status and color mode
  const statusColor = getStatusColor(effectiveStatus);

  // Human-friendly label for the primary status badge
  const statusBadgeLabel = isDisconnected
    ? "Reconnecting…"
    : effectiveStatus.toUpperCase();

  // Bg colors
  const bgColor = isDark
    ? effectiveStatus === "failed"
      ? "red.900"
      : effectiveStatus === "completed"
        ? "green.900"
        : effectiveStatus === "processing"
          ? "blue.900"
          : "gray.700"
    : effectiveStatus === "failed"
      ? "red.50"
      : effectiveStatus === "completed"
        ? "green.50"
        : effectiveStatus === "processing"
          ? "blue.50"
          : "gray.50";

  // Text colors
  const textColor = isDark
    ? effectiveStatus === "failed" ||
      effectiveStatus === "completed" ||
      effectiveStatus === "processing"
      ? "white"
      : "gray.100"
    : "gray.800";

  // Border colors
  const borderColor = `${statusColor}.${isDark ? "700" : "200"}`;

  // Status badge colors
  const statusBgColor =
    effectiveStatus === "processing"
      ? isDark
        ? "blue.800"
        : "blue.100"
      : `${statusColor}.${isDark ? "900" : "100"}`;
  const statusTextColor =
    effectiveStatus === "processing"
      ? isDark
        ? "blue.100"
        : "blue.800"
      : `${statusColor}.${isDark ? "200" : "800"}`;

  // Troubleshooting badge colors
  const tealBgColor = isDark ? "teal.900" : "teal.100";
  const tealTextColor = isDark ? "teal.200" : "teal.800";

  // Root cause badge colors
  const cyanBgColor = isDark ? "cyan.900" : "cyan.100";
  const cyanTextColor = isDark ? "cyan.200" : "cyan.800";

  // Error colors
  const errorTextColor = isDark ? "red.300" : "red.600";
  const errorBgColor = isDark ? "rgba(254, 178, 178, 0.2)" : "red.50";
  const errorBorderColor = isDark ? "red.400" : "red.500";

  // Special rendering for improve jobs - simpler UI
  if (isImprove || isDualImprove) {
    return (
      <Box
        p={4}
        borderWidth="1px"
        borderRadius="lg"
        width="100%"
        mb={3}
        bg={bgColor}
        color={textColor}
        boxShadow="md"
        position="relative"
        overflow="hidden"
        borderColor={borderColor}
      >
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          mb={3}
        >
          <Stack direction="row" spacing={2}>
            <Badge
              colorScheme={statusColor}
              fontSize="0.9em"
              fontWeight="bold"
              px={3}
              py={1.5}
              borderRadius="md"
              textTransform={isDisconnected ? "none" : "uppercase"}
              letterSpacing="0.5px"
              bg={statusBgColor}
              color={statusTextColor}
            >
              {statusBadgeLabel}
            </Badge>

            <Badge
              colorScheme="blue"
              fontSize="0.9em"
              fontWeight="bold"
              px={3}
              py={1.5}
              borderRadius="md"
              textTransform="uppercase"
              letterSpacing="0.5px"
              bg={isDark ? "blue.900" : "blue.100"}
              color={isDark ? "blue.200" : "blue.800"}
            >
              {isDualImprove ? "DUAL IMPROVE" : "IMPROVE"}
            </Badge>
          </Stack>

          <Stack direction="row" spacing={2}>
            {effectiveStatus === "completed" && (
              <Button
                size="sm"
                colorScheme="gray"
                variant="solid"
                onClick={handleViewResults}
                fontWeight="bold"
                _hover={{
                  transform: "translateY(-2px)",
                  bg: isDark ? "gray.600" : "gray.600",
                }}
                transition="all 0.2s"
                bg={isDark ? "gray.700" : "gray.500"}
                color="white"
              >
                {isDualImprove ? "View Improvements" : "View Improvement"}
              </Button>
            )}
            {!isTerminal && onCancel && (
              <Button
                size="sm"
                colorScheme="red"
                variant="outline"
                onClick={onCancel}
              >
                Cancel
              </Button>
            )}
            {isTerminal && onDismiss && (
              <Button size="sm" variant="ghost" onClick={onDismiss}>
                Dismiss
              </Button>
            )}
          </Stack>
        </Stack>

        {/* Query text */}
        {job.query && (
          <Text
            fontSize="md"
            fontWeight="bold"
            color={textColor}
            mb={3}
            noOfLines={2}
          >
            {job.query}
          </Text>
        )}

        {/* Progress bar for processing state */}
        {effectiveStatus === "processing" && (
          <Box mt={3}>
            <Box position="relative" w="full">
              <Box
                h="10px"
                bg={isDark ? "gray.700" : "gray.300"}
                borderRadius="full"
                overflow="hidden"
                position="relative"
                border="1px solid"
                borderColor={isDark ? "gray.600" : "gray.400"}
              >
                <Box
                  position="absolute"
                  top={0}
                  left={0}
                  h="full"
                  w="full"
                  bgGradient={
                    isDark
                      ? "linear(to-r, transparent, blue.400, blue.500, blue.400, transparent)"
                      : "linear(to-r, transparent, blue.500, blue.600, blue.500, transparent)"
                  }
                  animation="shimmer 1.5s linear infinite"
                  sx={{
                    "@keyframes shimmer": {
                      "0%": { transform: "translateX(-100%)" },
                      "100%": { transform: "translateX(100%)" },
                    },
                  }}
                />
              </Box>
            </Box>
          </Box>
        )}

        {/* Error display */}
        {job.error && (
          <Box
            p={3}
            mt={3}
            bg={errorBgColor}
            borderRadius="md"
            borderWidth="1px"
            borderColor={errorBorderColor}
          >
            <Text fontSize="sm" color={errorTextColor}>
              Error: {job.error}
            </Text>
          </Box>
        )}
      </Box>
    );
  }

  // Regular rendering for other job types
  return (
    <Box
      p={4}
      borderWidth="1px"
      borderRadius="lg"
      width="100%"
      mb={3}
      bg={bgColor}
      color={textColor}
      boxShadow="md"
      position="relative"
      overflow="hidden"
      borderColor={borderColor}
    >
      {isJobLoading && (
        <Spinner
          size="sm"
          thickness="2px"
          position="absolute"
          top={2}
          right={2}
        />
      )}
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="center"
        mb={3}
      >
        <Stack direction="row" spacing={2}>
          <Badge
            colorScheme={statusColor}
            fontSize="0.9em"
            fontWeight="bold"
            px={3}
            py={1.5}
            borderRadius="md"
            textTransform={isDisconnected ? "none" : "uppercase"}
            letterSpacing="0.5px"
            bg={statusBgColor}
            color={statusTextColor}
          >
            {statusBadgeLabel}
          </Badge>

          {isStandardResearch && (
            <Badge
              colorScheme="green"
              fontSize="0.9em"
              fontWeight="bold"
              px={3}
              py={1.5}
              borderRadius="md"
              textTransform="uppercase"
              letterSpacing="0.5px"
              bg={isDark ? "green.900" : "green.100"}
              color={isDark ? "green.200" : "green.800"}
            >
              STANDARD RESEARCH
            </Badge>
          )}
          {isDeepResearch && (
            <Badge
              colorScheme="orange" // Example color for deep research
              fontSize="0.9em"
              fontWeight="bold"
              px={3}
              py={1.5}
              borderRadius="md"
              textTransform="uppercase"
              letterSpacing="0.5px"
              bg={isDark ? "orange.900" : "orange.100"}
              color={isDark ? "orange.200" : "orange.800"}
            >
              DEEP RESEARCH
            </Badge>
          )}
          {isTroubleshooting && ( // This might be redundant if deep-research badge covers it, or adjust logic
            <Badge
              colorScheme="teal"
              fontSize="0.9em"
              fontWeight="bold"
              px={3}
              py={1.5}
              borderRadius="md"
              textTransform="uppercase"
              letterSpacing="0.5px"
              bg={tealBgColor}
              color={tealTextColor}
            >
              TROUBLESHOOTING
            </Badge>
          )}

          {isRootCauseAnalysis && (
            <Badge
              colorScheme="cyan"
              fontSize="0.9em"
              fontWeight="bold"
              px={3}
              py={1.5}
              borderRadius="md"
              textTransform="uppercase"
              letterSpacing="0.5px"
              bg={cyanBgColor}
              color={cyanTextColor}
            >
              ROOT CAUSE
            </Badge>
          )}

          {isKBIT && (
            <Badge
              colorScheme="purple"
              fontSize="0.9em"
              fontWeight="bold"
              px={3}
              py={1.5}
              borderRadius="md"
              textTransform="uppercase"
              letterSpacing="0.5px"
              bg={isDark ? "purple.900" : "purple.100"}
              color={isDark ? "purple.200" : "purple.800"}
            >
              KB-IT
            </Badge>
          )}

          {isImprove && (
            <Badge
              colorScheme="blue"
              fontSize="0.9em"
              fontWeight="bold"
              px={3}
              py={1.5}
              borderRadius="md"
              textTransform="uppercase"
              letterSpacing="0.5px"
              bg={isDark ? "blue.900" : "blue.100"}
              color={isDark ? "blue.200" : "blue.800"}
            >
              IMPROVE
            </Badge>
          )}

          {isDualImprove && (
            <Badge
              colorScheme="blue"
              fontSize="0.9em"
              fontWeight="bold"
              px={3}
              py={1.5}
              borderRadius="md"
              textTransform="uppercase"
              letterSpacing="0.5px"
              bg={isDark ? "blue.900" : "blue.100"}
              color={isDark ? "blue.200" : "blue.800"}
            >
              DUAL IMPROVE
            </Badge>
          )}

          {isDocumentReview && (
            <Badge
              colorScheme="orange"
              fontSize="0.9em"
              fontWeight="bold"
              px={3}
              py={1.5}
              borderRadius="md"
              textTransform="uppercase"
              letterSpacing="0.5px"
              bg={isDark ? "orange.900" : "orange.100"}
              color={isDark ? "orange.200" : "orange.800"}
            >
              DOCUMENT REVIEW
            </Badge>
          )}
        </Stack>

        <Stack direction="row" spacing={2}>
          {effectiveStatus === "completed" && (
            <Button
              size="sm"
              colorScheme="gray"
              variant="solid"
              onClick={handleViewResults}
              fontWeight="bold"
              _hover={{
                transform: "translateY(-2px)",
                bg: isDark ? "gray.600" : "gray.600",
              }}
              transition="all 0.2s"
              bg={isDark ? "gray.700" : "gray.500"}
              color="white"
            >
              {isRootCauseAnalysis
                ? "View Analysis"
                : isKBIT
                  ? "View KB Article"
                  : isImprove
                    ? "View Improvement"
                    : isDualImprove
                      ? "View Improvements"
                      : isDocumentReview
                        ? "View Review"
                        : isTroubleshooting
                          ? "View Solution"
                          : isDeepResearch || isStandardResearch
                            ? "View Research"
                            : "View Results"}
            </Button>
          )}
          {!isTerminal && onCancel && (
            <Button
              size="sm"
              colorScheme="red"
              variant="outline"
              onClick={onCancel}
            >
              Cancel
            </Button>
          )}
          {isTerminal && onDismiss && (
            <Button size="sm" variant="ghost" onClick={onDismiss}>
              Dismiss
            </Button>
          )}
        </Stack>
      </Stack>

      <Box mb={3}>
        {/* Display Job Query if available and not part of progress */}
        {job.query && !job.progress?.includes(job.query) && (
          <Text
            fontSize="md"
            fontWeight="bold"
            color={textColor}
            mb={1}
            noOfLines={2}
          >
            {job.query}
          </Text>
        )}

        {/* Phase label */}
        <Text
          fontSize="sm"
          fontWeight="bold"
          color={textColor}
          letterSpacing="0.2px"
          mb={1}
        >
          {getPhaseLabel(effectiveStatus, job.progress || "")}
        </Text>

        {/* Detailed progress text - hide for processing improve jobs */}
        {job.progress &&
        !((isImprove || isDualImprove) && effectiveStatus === "processing") ? (
          <Text
            fontSize="xs"
            fontWeight="medium"
            color={textColor}
            opacity={0.9}
            letterSpacing="0.2px"
          >
            {job.progress}
          </Text>
        ) : (
          isJobLoading && <Skeleton height="10px" w="80%" />
        )}
      </Box>

      {/* Progress visualization for improve jobs - show pulsing bar immediately */}
      {(isImprove || isDualImprove) && effectiveStatus === "processing" && (
        <Box mt={3}>
          <Box position="relative" w="full">
            {/* Background track */}
            <Box
              h="10px"
              bg={isDark ? "gray.700" : "gray.300"}
              borderRadius="full"
              overflow="hidden"
              position="relative"
              border="1px solid"
              borderColor={isDark ? "gray.600" : "gray.400"}
            >
              {/* Animated bar */}
              <Box
                position="absolute"
                top={0}
                left={0}
                h="full"
                w="full"
                bgGradient={
                  isDark
                    ? "linear(to-r, transparent, blue.400, blue.500, blue.400, transparent)"
                    : "linear(to-r, transparent, blue.500, blue.600, blue.500, transparent)"
                }
                animation="shimmer 1.5s linear infinite"
                sx={{
                  "@keyframes shimmer": {
                    "0%": { transform: "translateX(-100%)" },
                    "100%": { transform: "translateX(100%)" },
                  },
                }}
              />
            </Box>
          </Box>
        </Box>
      )}

      {/* Progress visualization for multi-step jobs */}
      {["planning", "searching", "synthesizing"].includes(job.status) &&
        !(isImprove || isDualImprove) && (
          <Box>
            {/* Progress bar with phase indicators */}
            <Box
              display="flex"
              justifyContent="space-between"
              alignItems="center"
              mb={2}
              px={1}
              fontSize="xs"
              color={textColor}
              opacity={0.8}
            >
              <Box
                fontWeight={job.status === "planning" ? "bold" : "normal"}
                color={
                  job.status === "planning"
                    ? `${statusColor}.${isDark ? "300" : "600"}`
                    : undefined
                }
              >
                Problem
              </Box>
              <Box
                fontWeight={job.status === "searching" ? "bold" : "normal"}
                color={
                  job.status === "searching"
                    ? `${statusColor}.${isDark ? "300" : "600"}`
                    : undefined
                }
              >
                Search
              </Box>
              <Box
                fontWeight={job.status === "synthesizing" ? "bold" : "normal"}
                color={
                  job.status === "synthesizing"
                    ? `${statusColor}.${isDark ? "300" : "600"}`
                    : undefined
                }
              >
                Analysis
              </Box>
            </Box>

            {/* Actual progress bar */}
            <Progress
              size="sm"
              value={
                job.status === "planning"
                  ? 33
                  : job.status === "searching"
                    ? 66
                    : job.status === "synthesizing"
                      ? 90
                      : 0
              }
              colorScheme={statusColor}
              bg={isDark ? "gray.600" : "gray.100"}
              borderRadius="full"
              mb={1}
              transition="all 0.8s ease-in-out"
              sx={{
                div: { transition: "all 0.8s ease-in-out" },
              }}
            />

            {/* Animated indeterminate progress for current phase */}
            <Progress
              size="xs"
              isIndeterminate
              colorScheme={statusColor}
              bg="transparent"
              borderRadius="full"
              transition="all 0.5s ease-in-out"
              animation="progress-pulse 2s infinite"
              sx={{
                "@keyframes progress-pulse": {
                  "0%": { opacity: 0.7 },
                  "50%": { opacity: 1 },
                  "100%": { opacity: 0.7 },
                },
                div: { height: "4px" },
              }}
            />

            {/* Individual search queries section - only for root cause or deep research jobs in search phase */}
            {(isRootCauseAnalysis ||
              isDeepResearch ||
              isTroubleshooting ||
              isStandardResearch) &&
              job.status === "searching" &&
              job.search_queries &&
              job.search_queries.length > 0 && (
                <Box
                  mt={4}
                  className="search-queries-container"
                  borderWidth="1px"
                  borderRadius="md"
                  p={3}
                  borderColor={`${statusColor}.${isDark ? "700" : "200"}`}
                  animation="fadeIn 0.5s ease-out forwards"
                >
                  <Flex
                    justify="space-between"
                    align="center"
                    mb={2}
                    onClick={() => setShowSearchQueries(!showSearchQueries)}
                    cursor="pointer"
                  >
                    <Text fontSize="xs" fontWeight="bold">
                      Search Queries (
                      {
                        displayQueries.filter((q) => q.status === "completed")
                          .length
                      }
                      /{displayQueries.length || 5} completed)
                    </Text>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowSearchQueries(!showSearchQueries);
                      }}
                    >
                      {showSearchQueries ? "Hide" : "Show"}
                    </Button>
                  </Flex>

                  <Collapse in={showSearchQueries} animateOpacity>
                    <Stack spacing={2} className="search-queries-list">
                      {job.search_queries?.map((query, i) => (
                        <Box
                          key={`query-${i}`}
                          p={2}
                          borderWidth="1px"
                          borderRadius="md"
                          borderColor={
                            query.status === "completed"
                              ? `green.${isDark ? "600" : "200"}`
                              : query.status === "in_progress"
                                ? `blue.${isDark ? "600" : "200"}`
                                : query.status === "failed"
                                  ? `red.${isDark ? "600" : "200"}`
                                  : `gray.${isDark ? "600" : "200"}`
                          }
                          bg={
                            query.status === "completed"
                              ? `green.${isDark ? "900" : "50"}`
                              : query.status === "in_progress"
                                ? `blue.${isDark ? "900" : "50"}`
                                : query.status === "failed"
                                  ? `red.${isDark ? "900" : "50"}`
                                  : `gray.${isDark ? "700" : "50"}`
                          }
                          transition="all 0.2s"
                        >
                          <Flex justify="space-between" align="center" mb={1}>
                            <Text fontSize="xs" fontWeight="bold">
                              Search {query.index + 1}/{query.total}
                            </Text>
                            <Badge
                              colorScheme={
                                query.status === "completed"
                                  ? "green"
                                  : query.status === "in_progress"
                                    ? "blue"
                                    : query.status === "failed"
                                      ? "red"
                                      : "gray"
                              }
                              fontSize="0.6em"
                              variant="solid"
                              px={2}
                              py={0.5}
                            >
                              {query.status
                                ? query.status.toUpperCase()
                                : "UNKNOWN"}
                            </Badge>
                          </Flex>

                          <Text fontSize="xs" noOfLines={1} title={query.query}>
                            {query.query || "Query details unavailable"}
                          </Text>

                          {query.status === "in_progress" && (
                            <Progress
                              size="xs"
                              isIndeterminate
                              colorScheme="blue"
                              mt={1}
                              borderRadius="full"
                            />
                          )}

                          {query.status === "completed" &&
                            query.characters &&
                            query.characters > 0 && (
                              <Text
                                fontSize="xs"
                                color={isDark ? "green.300" : "green.600"}
                                mt={1}
                              >
                                Found {query.characters} characters
                              </Text>
                            )}
                        </Box>
                      ))}
                    </Stack>
                  </Collapse>
                </Box>
              )}
          </Box>
        )}

      {job.error && (
        <Text
          color={errorTextColor}
          fontSize="sm"
          mt={3}
          fontWeight="medium"
          p={3}
          bg={errorBgColor}
          borderRadius="md"
          borderLeft="3px solid"
          borderColor={errorBorderColor}
        >
          {job.error}
        </Text>
      )}
    </Box>
  );
};

export default React.memo(ResearchJobItem);
