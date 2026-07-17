import React from "react";
import { ChakraProvider } from "@chakra-ui/react";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
} from "@testing-library/react";
import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

import PublishArticleAction from "../PublishArticleAction";

const writeConnectorDescriptor = {
  name: "servicenow",
  title: "ServiceNow",
  kinds: ["kb_article"],
  capabilities: ["fetch", "search", "write_kb"],
  configured: true,
  write_target: "dev12345.service-now.com",
};

const noWriteConnectorDescriptor = {
  name: "jira",
  title: "Jira Service Desk",
  kinds: ["ticket"],
  capabilities: ["fetch"],
  configured: false,
  write_target: null,
};

const jsonResponse = (body: unknown, ok = true, status = 200) => ({
  ok,
  status,
  json: () => Promise.resolve(body),
});

const article = { title: "Disk Space Alert Resolution", html: "<p>body</p>" };

let uuidCounter = 0;
const stubUuid = () => {
  uuidCounter = 0;
  vi.stubGlobal("crypto", {
    ...globalThis.crypto,
    randomUUID: vi.fn(() => `uuid-${++uuidCounter}-aaaaaaaa`),
  });
};

const renderAction = (contentKey: unknown = "content-1") => {
  const getArticle = vi.fn(() => article);
  const utils = render(
    <ChakraProvider>
      <PublishArticleAction getArticle={getArticle} contentKey={contentKey} />
    </ChakraProvider>,
  );
  return { getArticle, ...utils };
};

describe("PublishArticleAction", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    stubUuid();
    fetchMock = vi.fn((url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      if (url === "/api/connectors" && method === "GET") {
        return Promise.resolve(jsonResponse([writeConnectorDescriptor]));
      }
      if (url === "/api/connectors/servicenow/write" && method === "POST") {
        return Promise.resolve(
          jsonResponse({
            connector: "servicenow",
            created: true,
            external_id: "KB0012345",
            url: "https://dev12345.service-now.com/kb/KB0012345",
          }),
        );
      }
      return Promise.reject(new Error(`Unhandled fetch: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders nothing when no connector advertises write_kb", async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/connectors") {
        return Promise.resolve(jsonResponse([noWriteConnectorDescriptor]));
      }
      return Promise.reject(new Error(`Unhandled fetch: ${url}`));
    });

    renderAction();

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith("/api/connectors");
    });
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows the button and dialog with the write_target hostname", async () => {
    renderAction();

    const button = await screen.findByRole("button", {
      name: "Publish to ServiceNow",
    });
    fireEvent.click(button);

    expect(
      await screen.findByText(
        "This will create a draft article on dev12345.service-now.com.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByDisplayValue(article.title)).toBeInTheDocument();
  });

  it("posts the edited title and correlation_id, success toast on created=true", async () => {
    renderAction();

    const button = await screen.findByRole("button", {
      name: "Publish to ServiceNow",
    });
    fireEvent.click(button);

    const titleInput = await screen.findByDisplayValue(article.title);
    fireEvent.change(titleInput, { target: { value: "Edited Title" } });

    const publishButton = screen.getByRole("button", { name: "Publish" });
    fireEvent.click(publishButton);

    await waitFor(() => {
      const writeCalls = fetchMock.mock.calls.filter(
        ([url]) => url === "/api/connectors/servicenow/write",
      );
      expect(writeCalls).toHaveLength(1);
    });

    const [, init] = fetchMock.mock.calls.find(
      ([url]) => url === "/api/connectors/servicenow/write",
    ) as [string, RequestInit];
    const body = JSON.parse(init.body as string);
    expect(body).toEqual({
      title: "Edited Title",
      body_html: article.html,
      correlation_id: "uuid-1-aaaaaaaa",
    });

    expect(
      await screen.findByText("Draft created in ServiceNow"),
    ).toBeInTheDocument();
  });

  it("sends the same correlation_id for two publish clicks with the same contentKey", async () => {
    renderAction("content-1");

    for (let attempt = 0; attempt < 2; attempt++) {
      const button = await screen.findByRole("button", {
        name: "Publish to ServiceNow",
      });
      fireEvent.click(button);
      const publishButton = await screen.findByRole("button", {
        name: "Publish",
      });
      fireEvent.click(publishButton);
      await waitFor(() => {
        const writeCalls = fetchMock.mock.calls.filter(
          ([url]) => url === "/api/connectors/servicenow/write",
        );
        expect(writeCalls).toHaveLength(attempt + 1);
      });
    }

    const writeCalls = fetchMock.mock.calls.filter(
      ([url]) => url === "/api/connectors/servicenow/write",
    );
    const correlationIds = writeCalls.map(([, init]) => {
      const body = JSON.parse((init as RequestInit).body as string);
      return body.correlation_id;
    });
    expect(correlationIds[0]).toBe(correlationIds[1]);
  });

  it("shows an error toast and keeps the dialog open on backend failure", async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      if (url === "/api/connectors" && method === "GET") {
        return Promise.resolve(jsonResponse([writeConnectorDescriptor]));
      }
      if (url === "/api/connectors/servicenow/write" && method === "POST") {
        return Promise.resolve(
          jsonResponse(
            { detail: "Upstream write failed: timeout" },
            false,
            502,
          ),
        );
      }
      return Promise.reject(new Error(`Unhandled fetch: ${url}`));
    });

    renderAction();

    const button = await screen.findByRole("button", {
      name: "Publish to ServiceNow",
    });
    fireEvent.click(button);

    const publishButton = await screen.findByRole("button", {
      name: "Publish",
    });
    fireEvent.click(publishButton);

    expect(
      await screen.findByText("Upstream write failed: timeout"),
    ).toBeInTheDocument();
    // Dialog stays open: the title input is still present.
    expect(screen.getByDisplayValue(article.title)).toBeInTheDocument();
  });
});
