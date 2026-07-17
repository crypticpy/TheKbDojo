// Search query component for displaying individual search queries with controlled timing
import React, { useState } from "react";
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
} from "@chakra-ui/react";
import { DisplaySearchQuery } from "../../hooks/useSearchQueryDisplay";

// Note: We're using CSS animations directly in the component
// The animation names (fadeIn, pulse, shimmer) are defined in global CSS

interface SearchQueryDisplayProps {
  displayQueries: DisplaySearchQuery[];
  statusColor: string;
  isRootCauseAnalysis: boolean;
  isSearching: boolean;
}

const SearchQueryDisplay: React.FC<SearchQueryDisplayProps> = ({
  displayQueries,
  statusColor,
  isRootCauseAnalysis,
  isSearching,
}) => {
  const { colorMode } = useColorMode();
  const isDark = colorMode === "dark";
  const [showSearchQueries, setShowSearchQueries] = useState<boolean>(true);

  // Only show for root cause analysis in searching state
  if (!isRootCauseAnalysis || !isSearching) {
    return null;
  }

  return (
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
          {displayQueries.filter((q) => q.status === "completed").length}/
          {displayQueries.length || 5} completed)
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
          {displayQueries.length > 0
            ? displayQueries.map((query, i) => (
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
                  transition="all 0.5s ease"
                  animation={`fadeIn ${0.3 + i * 0.1}s ease-out forwards`}
                  sx={{
                    "&:hover": {
                      transform: "translateY(-2px)",
                      boxShadow: "md",
                    },
                  }}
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
                      {query.status.toUpperCase()}
                    </Badge>
                  </Flex>

                  <Text fontSize="xs" noOfLines={1} title={query.query}>
                    {query.query}
                  </Text>

                  {query.status === "in_progress" && (
                    <Progress
                      size="xs"
                      isIndeterminate
                      colorScheme="blue"
                      mt={1}
                      borderRadius="full"
                      sx={{
                        "& > div": {
                          animation: "shimmer 1.5s infinite linear !important",
                        },
                      }}
                    />
                  )}

                  {query.status === "pending" && (
                    <Box
                      mt={1}
                      h="6px"
                      w="100%"
                      borderRadius="full"
                      bg={`gray.${isDark ? "600" : "100"}`}
                      opacity={0.5}
                    />
                  )}

                  {query.status === "completed" &&
                    query.characters &&
                    query.characters > 0 && (
                      <Text
                        fontSize="xs"
                        color={isDark ? "green.300" : "green.600"}
                        mt={1}
                        animation="fadeIn 0.5s ease-out"
                      >
                        Found {query.characters} characters of content
                      </Text>
                    )}
                </Box>
              ))
            : // Show skeleton loading state while queries are being generated
              Array.from({ length: 5 }).map((_, i) => (
                <Box
                  key={`skeleton-${i}`}
                  p={2}
                  borderWidth="1px"
                  borderRadius="md"
                  borderColor={`gray.${isDark ? "600" : "200"}`}
                  bg={`gray.${isDark ? "700" : "50"}`}
                  opacity={0.7}
                  animation={`pulse ${1.5 + i * 0.2}s infinite ease-in-out`}
                  transition="all 0.2s"
                >
                  <Flex justify="space-between" align="center" mb={1}>
                    <Box
                      bg={`gray.${isDark ? "600" : "200"}`}
                      height="12px"
                      width="80px"
                      borderRadius="full"
                    />
                    <Box
                      bg={`gray.${isDark ? "600" : "200"}`}
                      height="18px"
                      width="60px"
                      borderRadius="full"
                    />
                  </Flex>

                  <Box
                    bg={`gray.${isDark ? "600" : "200"}`}
                    height="10px"
                    width="90%"
                    borderRadius="full"
                    mt={2}
                  />

                  <Box
                    bg={`gray.${isDark ? "600" : "200"}`}
                    height="6px"
                    width="100%"
                    borderRadius="full"
                    mt={2}
                  />
                </Box>
              ))}
        </Stack>
      </Collapse>
    </Box>
  );
};

export default SearchQueryDisplay;
