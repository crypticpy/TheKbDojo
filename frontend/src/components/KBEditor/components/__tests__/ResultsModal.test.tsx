import React from "react";
import { ChakraProvider } from "@chakra-ui/react";
import { render, screen } from "@testing-library/react";
import { vi, describe, it, expect } from "vitest";

import ResultsModal from "../ResultsModal";
import { AgentContent, ResultsModalProps } from "../../types";

const noop = () => {};

const baseAgentContent: AgentContent = {
  content: "<p>Hello world</p>",
  format: "html",
  metadata: null,
};

const renderComponent = (overrideProps: Partial<ResultsModalProps> = {}) => {
  const props: ResultsModalProps = {
    isOpen: true,
    onClose: vi.fn(),
    isLoading: false,
    modalTitle: "Test Modal",
    modalContent: baseAgentContent,
    modalSources: [],
    improvementVersions: [],
    selectedVersionId: "",
    onVersionSelect: noop,
    originalText: "",
    reviewedContent: null,
    editorRef: { current: null },
    includeSourcesInInsertion: false,
    setIncludeSourcesInInsertion: noop,
    onModalEditor: null,
    onRegenerate: noop,
    onRegenerateWithQuery: noop,
    initialQuery: "",
    ...overrideProps,
  };

  return render(
    <ChakraProvider>
      <ResultsModal {...props} />
    </ChakraProvider>,
  );
};

describe("ResultsModal", () => {
  it("sanitizes dangerous HTML from modal content", () => {
    const malicious: AgentContent = {
      content: "<div><script>bad()</script><h2>Heading</h2></div>",
      format: "html",
    };

    renderComponent({ modalContent: malicious });

    expect(screen.getByText("Heading")).toBeInTheDocument();
    expect(screen.queryByText(/bad\(\)/)).not.toBeInTheDocument();
  });

  it("renders improvement versions using normalized content", () => {
    const improvementContent: AgentContent = {
      content: "<strong>Improved</strong>",
      format: "html",
    };

    renderComponent({
      improvementVersions: [
        {
          version_id: "concise",
          description: "Concise",
          improved_text: improvementContent,
        },
      ],
      selectedVersionId: "concise",
      modalContent: improvementContent,
    });

    expect(screen.getByText(/concise version/i)).toBeInTheDocument();
    expect(screen.getByText("Improved")).toBeInTheDocument();
  });

  it("shows sources section when provided", () => {
    renderComponent({
      modalSources: [
        { title: "Source A", url: "https://example.com" },
        { title: "Source B", url: "https://example.org" },
      ],
      modalTitle: "Research Summary",
    });

    expect(screen.getByText(/sources: 2 references/i)).toBeInTheDocument();
  });
});
