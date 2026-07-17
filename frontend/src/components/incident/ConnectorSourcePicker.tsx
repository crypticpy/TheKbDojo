// frontend/src/components/incident/ConnectorSourcePicker.tsx
// Data-driven source picker for the incident modal (Stage 7, WP-7.2).
// Renders purely from the backend connector registry - no connector name
// is ever hardcoded here.

import React, { useEffect, useState } from "react";
import {
  VStack,
  Text,
  Select,
  Input,
  Button,
  Spinner,
  Center,
  Alert,
  AlertIcon,
  FormControl,
  FormLabel,
  FormHelperText,
  useToast,
} from "@chakra-ui/react";
import { IncidentData } from "./types";
import {
  ConnectorDescriptor,
  ConnectorSearchHit,
  documentToIncident,
  fetchConnectorDocument,
  listConnectors,
} from "./utils/connectorApi";
import { useConnectorSearch } from "./hooks/useConnectorSearch";
import ConnectorSearchResults from "./ConnectorSearchResults";

interface ConnectorSourcePickerProps {
  onIncidentLoaded: (incident: IncidentData) => void;
  onClose: () => void;
  setError: (e: string | null) => void;
}

// A connector's kinds[0] is its primary ticket-like kind (backend convention);
// that is what the picker fetches/searches with.
const isSelectable = (connector: ConnectorDescriptor): boolean =>
  connector.configured &&
  connector.capabilities.includes("fetch") &&
  connector.kinds.length > 0;

const optionLabel = (connector: ConnectorDescriptor): string => {
  if (!connector.configured) return `${connector.title} (not configured)`;
  return connector.title;
};

const ConnectorSourcePicker: React.FC<ConnectorSourcePickerProps> = ({
  onIncidentLoaded,
  onClose,
  setError,
}) => {
  const toast = useToast();
  const [connectors, setConnectors] = useState<ConnectorDescriptor[] | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedConnector, setSelectedConnector] = useState("");
  const [externalId, setExternalId] = useState("");
  const [fetching, setFetching] = useState(false);
  const [loadingHitKey, setLoadingHitKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listConnectors()
      .then((list) => {
        if (cancelled) return;
        setConnectors(list);
        const firstConfigured = list.find(isSelectable);
        if (firstConfigured) setSelectedConnector(firstConfigured.name);
      })
      .catch((e: any) => {
        if (cancelled) return;
        setLoadError(e?.message || "Failed to load connectors");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSearchError = (message: string) => setError(message);

  const selectedDescriptor =
    connectors?.find((c) => c.name === selectedConnector) ?? null;
  const kind = selectedDescriptor?.kinds[0] ?? "";

  const {
    query,
    setQuery,
    results,
    total,
    nextCursor,
    isSearching,
    isLoadingMore,
    searchFailed,
    loadMore,
    resetSearch,
  } = useConnectorSearch(selectedConnector || null, kind, handleSearchError);

  const handleConnectorChange = (name: string) => {
    setSelectedConnector(name);
    setExternalId("");
    resetSearch();
    setError(null);
  };

  const loadIncident = async (
    connector: string,
    id: string,
    kind: string,
    key: string,
  ) => {
    try {
      const response = await fetchConnectorDocument(connector, id, kind);
      onIncidentLoaded(documentToIncident(response));
      onClose();
    } catch (e: any) {
      setError(e?.message || "Failed to fetch incident");
    } finally {
      setLoadingHitKey((current) => (current === key ? null : current));
    }
  };

  const handleDirectFetch = async () => {
    if (!externalId.trim()) {
      toast({
        title: "Record ID required",
        status: "warning",
        duration: 2500,
      });
      return;
    }
    if (fetching || loadingHitKey) return;
    setFetching(true);
    try {
      await loadIncident(selectedConnector, externalId.trim(), kind, "direct");
    } finally {
      setFetching(false);
    }
  };

  const handleHitClick = (hit: ConnectorSearchHit) => {
    const key = `${hit.connector}-${hit.external_id}`;
    if (fetching || loadingHitKey) return;
    setLoadingHitKey(key);
    loadIncident(hit.connector, hit.external_id, hit.kind, key);
  };

  if (loadError) {
    return (
      <Alert status="error">
        <AlertIcon />
        {loadError}
      </Alert>
    );
  }

  if (connectors === null) {
    return (
      <Center py={8}>
        <Spinner />
      </Center>
    );
  }

  if (connectors.length === 0) {
    return (
      <Alert status="info">
        <AlertIcon />
        No external sources are configured on this server.
      </Alert>
    );
  }

  const showNoMatches =
    !isSearching &&
    !searchFailed &&
    query.trim().length >= 2 &&
    results.length === 0;

  return (
    <VStack spacing={3} align="stretch">
      <FormControl>
        <FormLabel>Source</FormLabel>
        <Select
          value={selectedConnector}
          onChange={(e) => handleConnectorChange(e.target.value)}
        >
          {connectors.map((connector) => (
            <option
              key={connector.name}
              value={connector.name}
              disabled={!isSelectable(connector)}
            >
              {optionLabel(connector)}
            </option>
          ))}
        </Select>
      </FormControl>

      <FormControl>
        <FormLabel>Record ID</FormLabel>
        <Input
          placeholder="INC0012345 or PROJ-123"
          value={externalId}
          onChange={(e) => setExternalId(e.target.value)}
          isDisabled={!selectedConnector}
        />
        <FormHelperText>
          Credentials and connection details for external sources are
          configured on the server.
        </FormHelperText>
      </FormControl>
      <Button
        colorScheme="purple"
        isLoading={fetching}
        onClick={handleDirectFetch}
        isDisabled={!selectedConnector}
      >
        Fetch Record
      </Button>

      <FormControl>
        <FormLabel>Search</FormLabel>
        <Input
          placeholder="Search records…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          isDisabled={!selectedConnector}
        />
      </FormControl>

      {isSearching && (
        <Center py={2}>
          <Spinner size="sm" />
        </Center>
      )}

      {showNoMatches && (
        <Text fontSize="sm" color="gray.500">
          No matches.
        </Text>
      )}

      {results.length > 0 && (
        <ConnectorSearchResults
          results={results}
          total={total}
          nextCursor={nextCursor}
          isLoadingMore={isLoadingMore}
          loadingHitKey={loadingHitKey}
          onLoadMore={loadMore}
          onHitClick={handleHitClick}
        />
      )}
    </VStack>
  );
};

export default ConnectorSourcePicker;
