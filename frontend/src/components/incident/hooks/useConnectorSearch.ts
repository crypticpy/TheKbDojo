// frontend/src/components/incident/hooks/useConnectorSearch.ts
// Debounced, cancellable live search against a single connector (Stage 7, WP-7.2).

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ConnectorSearchHit,
  searchConnector,
} from "../utils/connectorApi";

const DEBOUNCE_MS = 400;
const MIN_QUERY_LENGTH = 2;
const PAGE_SIZE = 10;

export const useConnectorSearch = (
  connectorName: string | null,
  kind: string,
  onError: (message: string) => void,
) => {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ConnectorSearchHit[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);

  // Guards against a stale response (connector/query changed while a
  // request was in flight) clobbering newer results.
  const seqRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const runSearch = useCallback(
    async (q: string) => {
      if (!connectorName) return;
      const seq = ++seqRef.current;
      setIsSearching(true);
      try {
        const page = await searchConnector(
          connectorName,
          q,
          kind,
          PAGE_SIZE,
          null,
        );
        if (seq !== seqRef.current) return;
        setResults(page.items);
        setTotal(page.total);
        setNextCursor(page.next_cursor);
        setSearchFailed(false);
      } catch (e: any) {
        if (seq !== seqRef.current) return;
        setSearchFailed(true);
        onError(e?.message || "Search failed");
      } finally {
        if (seq === seqRef.current) setIsSearching(false);
      }
    },
    [connectorName, kind, onError],
  );

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    // Any change to connector/query invalidates in-flight requests.
    seqRef.current += 1;

    const trimmed = query.trim();
    if (!connectorName || trimmed.length < MIN_QUERY_LENGTH) {
      setResults([]);
      setTotal(null);
      setNextCursor(null);
      setIsSearching(false);
      setSearchFailed(false);
      return;
    }

    timerRef.current = setTimeout(() => {
      runSearch(trimmed);
    }, DEBOUNCE_MS);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, connectorName]);

  const loadMore = useCallback(async () => {
    if (!connectorName || !nextCursor || isLoadingMore || isSearching) return;
    const seq = ++seqRef.current;
    setIsLoadingMore(true);
    try {
      const page = await searchConnector(
        connectorName,
        query.trim(),
        kind,
        PAGE_SIZE,
        nextCursor,
      );
      if (seq !== seqRef.current) return;
      setResults((prev) => [...prev, ...page.items]);
      setTotal(page.total);
      setNextCursor(page.next_cursor);
      setSearchFailed(false);
    } catch (e: any) {
      if (seq !== seqRef.current) return;
      setSearchFailed(true);
      onError(e?.message || "Search failed");
    } finally {
      if (seq === seqRef.current) setIsLoadingMore(false);
    }
  }, [connectorName, nextCursor, isLoadingMore, isSearching, query, kind, onError]);

  const resetSearch = useCallback(() => {
    seqRef.current += 1;
    if (timerRef.current) clearTimeout(timerRef.current);
    setQuery("");
    setResults([]);
    setTotal(null);
    setNextCursor(null);
    setSearchFailed(false);
    setIsSearching(false);
    setIsLoadingMore(false);
  }, []);

  return {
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
  };
};
