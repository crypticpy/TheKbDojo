import React from "react";
import { ChakraProvider } from "@chakra-ui/react";
import {
  render,
  screen,
  fireEvent,
  act,
  waitFor,
  cleanup,
} from "@testing-library/react";
import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

import ConnectorSourcePicker from "../ConnectorSourcePicker";

const connectorsMock = [
  {
    name: "servicenow",
    title: "ServiceNow",
    kinds: ["incident"],
    capabilities: ["fetch", "search"],
    configured: true,
  },
  {
    name: "jira",
    title: "Jira Service Desk",
    kinds: ["ticket"],
    capabilities: ["fetch"],
    configured: false,
  },
];

const searchPageMock = {
  items: [
    {
      connector: "servicenow",
      kind: "incident",
      external_id: "INC0099",
      title: "Disk space alert",
      snippet: "Disk usage above 90% on host db-01",
      url: null,
    },
  ],
  total: 1,
  next_cursor: null,
};

const fetchDocumentMock = {
  document: {
    connector: "servicenow",
    kind: "incident",
    external_id: "INC0099",
    title: "Disk space alert",
    url: null,
    fields: { description: "Disk usage above 90%", caller_id: "jdoe" },
    notes: [],
    fetched_at: 0,
  },
  context_text: "context",
};

const jsonResponse = (body: unknown) => ({
  ok: true,
  json: () => Promise.resolve(body),
});

const renderPicker = () => {
  const props = {
    onIncidentLoaded: vi.fn(),
    onClose: vi.fn(),
    setError: vi.fn(),
  };
  render(
    <ChakraProvider>
      <ConnectorSourcePicker {...props} />
    </ChakraProvider>,
  );
  return props;
};

describe("ConnectorSourcePicker", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn((url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      if (url === "/api/connectors" && method === "GET") {
        return Promise.resolve(jsonResponse(connectorsMock));
      }
      if (url.endsWith("/search") && method === "POST") {
        return Promise.resolve(jsonResponse(searchPageMock));
      }
      if (url.endsWith("/fetch") && method === "POST") {
        return Promise.resolve(jsonResponse(fetchDocumentMock));
      }
      return Promise.reject(new Error(`Unhandled fetch: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("renders connector options from the registry data alone", async () => {
    renderPicker();

    expect(await screen.findByText("ServiceNow")).toBeInTheDocument();
    expect(screen.getByText(/Jira Service Desk/)).toBeInTheDocument();
  });

  it("disables an unconfigured connector option", async () => {
    renderPicker();
    await screen.findByText("ServiceNow");

    const option = screen
      .getByText(/Jira Service Desk \(not configured\)/)
      .closest("option") as HTMLOptionElement;
    expect(option).not.toBeNull();
    expect(option.disabled).toBe(true);
  });

  it("shows the not-configured empty state when the registry is empty", async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/connectors") return Promise.resolve(jsonResponse([]));
      return Promise.reject(new Error(`Unhandled fetch: ${url}`));
    });

    renderPicker();

    expect(
      await screen.findByText(
        "No external sources are configured on this server.",
      ),
    ).toBeInTheDocument();
  });

  it("fires exactly one debounced search call and renders hit titles", async () => {
    renderPicker();
    await screen.findByText("ServiceNow");

    vi.useFakeTimers();
    const searchInput = screen.getByPlaceholderText("Search records…");
    fireEvent.change(searchInput, { target: { value: "disk" } });

    act(() => {
      vi.advanceTimersByTime(400);
    });
    // The debounced search is now in flight; switch back to real timers so
    // RTL's polling can observe the fetch mock's promise chain resolving.
    vi.useRealTimers();

    await waitFor(() => {
      const searchCalls = fetchMock.mock.calls.filter(([url]) =>
        String(url).endsWith("/search"),
      );
      expect(searchCalls).toHaveLength(1);
    });
    expect(await screen.findByText("Disk space alert")).toBeInTheDocument();
  });

  it("loads the incident and closes the modal when a search hit is clicked", async () => {
    const props = renderPicker();
    await screen.findByText("ServiceNow");

    vi.useFakeTimers();
    const searchInput = screen.getByPlaceholderText("Search records…");
    fireEvent.change(searchInput, { target: { value: "disk" } });
    act(() => {
      vi.advanceTimersByTime(400);
    });
    vi.useRealTimers();

    const hit = await screen.findByText("Disk space alert");
    fireEvent.click(hit);

    await waitFor(() => {
      expect(props.onIncidentLoaded).toHaveBeenCalledTimes(1);
    });

    const incident = props.onIncidentLoaded.mock.calls[0][0];
    expect(incident.id).toBe("INC0099");
    expect(incident.title).toBe("Disk space alert");
    expect(props.onClose).toHaveBeenCalledTimes(1);

    const fetchCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).endsWith("/fetch"),
    );
    expect(fetchCalls).toHaveLength(1);
  });

  it("treats a Jira-like connector (kinds: issue) as selectable and fetches with its kind", async () => {
    const jiraConnectorsMock = [
      {
        name: "jira",
        title: "Jira",
        kinds: ["issue"],
        capabilities: ["fetch", "search"],
        configured: true,
        write_target: null,
      },
    ];
    const jiraFetchDocumentMock = {
      document: {
        connector: "jira",
        kind: "issue",
        external_id: "PROJ-123",
        title: "Login button unresponsive",
        url: null,
        fields: { description: "Button does nothing on click" },
        notes: [],
        fetched_at: 0,
      },
      context_text: "context",
    };
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      if (url === "/api/connectors" && method === "GET") {
        return Promise.resolve(jsonResponse(jiraConnectorsMock));
      }
      if (url.endsWith("/fetch") && method === "POST") {
        return Promise.resolve(jsonResponse(jiraFetchDocumentMock));
      }
      return Promise.reject(new Error(`Unhandled fetch: ${url}`));
    });

    const props = renderPicker();
    await screen.findByText("Jira");

    const option = screen.getByText("Jira").closest("option") as HTMLOptionElement;
    expect(option.disabled).toBe(false);

    const idInput = screen.getByPlaceholderText("INC0012345 or PROJ-123");
    fireEvent.change(idInput, { target: { value: "PROJ-123" } });
    fireEvent.click(screen.getByText("Fetch Record"));

    await waitFor(() => {
      expect(props.onIncidentLoaded).toHaveBeenCalledTimes(1);
    });

    const fetchCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).endsWith("/fetch"),
    );
    expect(fetchCalls).toHaveLength(1);
    const [url, init] = fetchCalls[0];
    expect(url).toBe("/api/connectors/jira/fetch");
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({
      external_id: "PROJ-123",
      kind: "issue",
    });
  });
});
