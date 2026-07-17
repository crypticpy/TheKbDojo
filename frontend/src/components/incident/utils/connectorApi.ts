// frontend/src/components/incident/utils/connectorApi.ts
// Client for the backend connector API (Stage 7, WP-7.1).
// The ServiceNow instance and credentials live in server config only;
// the client sends nothing but the record identifier.

import { IncidentData } from "../types";
import {
  handleFetchResponse,
  processError,
} from "../../KBEditor/utils/errorHandling";

export interface ConnectorContextNote {
  author: string;
  timestamp: string;
  kind: string;
  text: string;
}

export interface ConnectorContextDocument {
  connector: string;
  kind: string;
  external_id: string;
  title: string;
  url?: string | null;
  fields: Record<string, string>;
  notes: ConnectorContextNote[];
  fetched_at: number;
}

export interface ConnectorFetchResponse {
  document: ConnectorContextDocument;
  /** Delimited, length-capped flattening for AI context fields. */
  context_text: string;
}

export interface ConnectorDescriptor {
  name: string;
  title: string;
  kinds: string[];
  capabilities: string[];
  configured: boolean;
  write_target: string | null;
}

export interface ConnectorSearchHit {
  connector: string;
  kind: string;
  external_id: string;
  title: string;
  snippet: string;
  url?: string | null;
}

export interface ConnectorSearchPage {
  items: ConnectorSearchHit[];
  total: number | null;
  next_cursor: string | null;
}

export interface ConnectorWritePayload {
  title: string;
  body_html: string;
  correlation_id: string;
}

export interface ConnectorWriteResult {
  connector: string;
  created: boolean;
  external_id: string;
  url: string | null;
}

/** List the connectors registered on the server, configured or not. */
export const listConnectors = async (): Promise<ConnectorDescriptor[]> => {
  try {
    const response = await fetch("/api/connectors");
    return await handleFetchResponse(response);
  } catch (err) {
    const processedError = processError(
      err instanceof Error ? err : new Error(String(err)),
    );
    throw processedError.originalError;
  }
};

/** Run a live search against a connector, optionally paginating via cursor. */
export const searchConnector = async (
  connector: string,
  query: string,
  kind?: string,
  limit?: number,
  cursor?: string | null,
): Promise<ConnectorSearchPage> => {
  try {
    const response = await fetch(`/api/connectors/${connector}/search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, kind, limit, cursor: cursor ?? null }),
    });
    return await handleFetchResponse(response);
  } catch (err) {
    const processedError = processError(
      err instanceof Error ? err : new Error(String(err)),
    );
    throw processedError.originalError;
  }
};

/** Publish an article to a connector's write-back target (idempotent by correlation_id). */
export const writeToConnector = async (
  connector: string,
  payload: ConnectorWritePayload,
): Promise<ConnectorWriteResult> => {
  try {
    const response = await fetch(`/api/connectors/${connector}/write`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return await handleFetchResponse(response);
  } catch (err) {
    const processedError = processError(
      err instanceof Error ? err : new Error(String(err)),
    );
    throw processedError.originalError;
  }
};

export const fetchConnectorDocument = async (
  connector: string,
  externalId: string,
  kind = "incident",
): Promise<ConnectorFetchResponse> => {
  try {
    const response = await fetch(`/api/connectors/${connector}/fetch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ external_id: externalId, kind }),
    });
    // Use standardized error handling
    return await handleFetchResponse(response);
  } catch (err) {
    const processedError = processError(
      err instanceof Error ? err : new Error(String(err)),
    );
    throw processedError.originalError;
  }
};

/** Map a fetched ContextDocument into the IncidentData shape the app uses. */
export const documentToIncident = (
  response: ConnectorFetchResponse,
): IncidentData => {
  const { document, context_text } = response;
  const fields = document.fields;
  return {
    id: document.external_id,
    title: document.title || "ServiceNow Incident",
    description: fields.description || "",
    submitter: { name: fields.caller_id || "Unknown", email: "" },
    created_at: fields.opened_at || new Date().toISOString(),
    updated_at: fields.sys_updated_on || new Date().toISOString(),
    status: fields.state || "unknown",
    priority: fields.priority || "unknown",
    notes: document.notes.map((note, index) => ({
      id: `${document.external_id}-note-${index + 1}`,
      author: note.author || "unknown",
      timestamp: note.timestamp,
      content: note.text,
      type: note.kind === "work_note" ? "work_note" : "comment",
    })),
    logs: "",
    attachments: [],
    metadata: {
      connector: document.connector,
      url: document.url,
      context_text,
      document,
    },
  };
};
