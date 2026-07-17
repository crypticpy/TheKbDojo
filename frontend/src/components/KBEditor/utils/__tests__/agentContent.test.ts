import { describe, it, expect, beforeEach } from "vitest";

import {
  normalizeAgentContent,
  renderAgentContent,
  detectAgentContentFormat,
} from "../agentContent";

const resetDom = () => {
  if (typeof window !== "undefined") {
    document.body.innerHTML = "";
  }
};

describe("agentContent", () => {
  beforeEach(() => {
    resetDom();
  });

  it("detects formats from raw strings", () => {
    expect(detectAgentContentFormat("<p>Hello</p>")).toBe("html");
    expect(detectAgentContentFormat("# Heading")).toBe("markdown");
    expect(detectAgentContentFormat('{"key": 1}')).toBe("json");
    expect(detectAgentContentFormat("plain")).toBe("text");
  });

  it("normalizes string input into AgentContent", () => {
    const normalized = normalizeAgentContent("<h1>Title</h1>");
    expect(normalized).toEqual({
      content: "<h1>Title</h1>",
      format: "html",
      metadata: null,
    });
  });

  it("sanitizes html output while preserving structure", () => {
    const rendered = renderAgentContent(
      "<div><script>malicious()</script><h2>Heading</h2><p>Body</p></div>",
    );
    expect(rendered.agent.format).toBe("html");
    expect(rendered.html).toContain("<h2>Heading</h2>");
    expect(rendered.html).not.toContain("script");
  });

  it("renders markdown into html and markdown variants", () => {
    const source = "## Heading\n\n- Item";
    const rendered = renderAgentContent({
      content: source,
      format: "markdown",
    });
    expect(rendered.agent.format).toBe("markdown");
    expect(rendered.html).toContain("<h2>");
    expect(rendered.markdown).toContain("## Heading");
  });

  it("renders json payloads into code blocks", () => {
    const rendered = renderAgentContent('{"alpha": 123}');
    expect(rendered.agent.format).toBe("json");
    expect(rendered.html).toContain("<pre><code");
    expect(rendered.plainText).toContain("alpha");
  });
});
