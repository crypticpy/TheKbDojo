// frontend/src/components/incident/ConnectorSearchResults.tsx
// Presentational list for ConnectorSourcePicker search hits (Stage 7, WP-7.2).

import React from "react";
import {
  VStack,
  HStack,
  Box,
  Text,
  Button,
  Spinner,
  StackDivider,
} from "@chakra-ui/react";
import { ConnectorSearchHit } from "./utils/connectorApi";

interface ConnectorSearchResultsProps {
  results: ConnectorSearchHit[];
  total: number | null;
  nextCursor: string | null;
  isLoadingMore: boolean;
  loadingHitKey: string | null;
  onLoadMore: () => void;
  onHitClick: (hit: ConnectorSearchHit) => void;
}

const ConnectorSearchResults: React.FC<ConnectorSearchResultsProps> = ({
  results,
  total,
  nextCursor,
  isLoadingMore,
  loadingHitKey,
  onLoadMore,
  onHitClick,
}) => {
  return (
    <VStack spacing={1} align="stretch">
      {total !== null && (
        <Text fontSize="xs" color="gray.500">
          {total} matches
        </Text>
      )}
      <Box maxH="240px" overflowY="auto" borderWidth="1px" borderRadius="md">
        <VStack spacing={0} align="stretch" divider={<StackDivider />}>
          {results.map((hit) => {
            const key = `${hit.connector}-${hit.external_id}`;
            return (
              <Box
                key={key}
                p={2}
                cursor="pointer"
                _hover={{ bg: "gray.50" }}
                opacity={loadingHitKey === key ? 0.6 : 1}
                onClick={() => onHitClick(hit)}
              >
                <HStack justify="space-between" align="start">
                  <Box>
                    <Text fontWeight="bold">{hit.title || hit.external_id}</Text>
                    <Text fontSize="xs" color="gray.500">
                      {hit.external_id}
                      {hit.snippet ? ` — ${hit.snippet}` : ""}
                    </Text>
                  </Box>
                  {loadingHitKey === key && <Spinner size="xs" />}
                </HStack>
              </Box>
            );
          })}
        </VStack>
      </Box>
      {nextCursor && (
        <Button
          size="sm"
          variant="outline"
          onClick={onLoadMore}
          isLoading={isLoadingMore}
        >
          Load more
        </Button>
      )}
    </VStack>
  );
};

export default ConnectorSearchResults;
