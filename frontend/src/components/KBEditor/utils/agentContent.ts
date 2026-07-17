import DOMPurify from "dompurify";
import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { renderToStaticMarkup } from "react-dom/server";

import { AgentContent, AgentContentFormat } from "../types";

export interface RenderedAgentContent {
  agent: AgentContent;
  html: string;
  plainText: string;
  markdown: string;
}

const HTML_TAG_REGEX = /<\/?[a-zA-Z][^>]*>/;
const MARKDOWN_HEADING_REGEX = /^\s{0,3}#{1,6}\s/m;
const MARKDOWN_LINK_REGEX = /\[[^\]]+\]\([^\)]+\)/;

const escapeHtml = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const markdownToHtml = (markdown: string): string => {
  const element = React.createElement(
    ReactMarkdown,
    { remarkPlugins: [remarkGfm] },
    markdown,
  );
  return renderToStaticMarkup(element);
};

const sanitizeListStructure = (html: string): string =>
  html
    .replace(/<li>\s*<p>/g, "<li>")
    .replace(/<\/p>\s*<\/li>/g, "</li>")
    .replace(/<li>\s*<\/li>/g, "")
    .replace(/<p>\s*&nbsp;\s*<\/p>/g, "")
    .replace(/<p>\s*<\/p>/g, "");

const textToHtml = (text: string): string => {
  if (!text) {
    return "";
  }

  const escaped = escapeHtml(text);
  const paragraphs = escaped.split(/\n{2,}/).map((block) => {
    const withBreaks = block.replace(/\n/g, "<br/>");
    return `<p>${withBreaks}</p>`;
  });

  return paragraphs.join("");
};

const jsonToHtml = (jsonString: string): string => {
  const trimmed = jsonString.trim();
  let pretty = trimmed;

  try {
    const parsed = JSON.parse(trimmed);
    pretty = JSON.stringify(parsed, null, 2);
  } catch {
    // Leave as-is if parsing fails; backend should already normalize but we stay defensive.
  }

  return `<pre><code class="language-json">${escapeHtml(pretty)}</code></pre>`;
};

const htmlToPlainText = (html: string): string => {
  if (typeof window !== "undefined" && typeof document !== "undefined") {
    const temp = document.createElement("div");
    temp.innerHTML = html;
    return temp.textContent ?? temp.innerText ?? "";
  }

  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

const htmlToBasicMarkdown = (html: string): string => {
  if (!html) {
    return "";
  }

  let markdown = html
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "# $1\n\n")
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, "## $1\n\n")
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, "### $1\n\n")
    .replace(/<h4[^>]*>([\s\S]*?)<\/h4>/gi, "#### $1\n\n")
    .replace(/<h5[^>]*>([\s\S]*?)<\/h5>/gi, "##### $1\n\n")
    .replace(/<h6[^>]*>([\s\S]*?)<\/h6>/gi, "###### $1\n\n")
    .replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, "**$1**")
    .replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, "*$1*")
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, "`$1`")
    .replace(
      /<pre[^>]*>[\s\S]*?<code[^>]*>([\s\S]*?)<\/code>[\s\S]*?<\/pre>/gi,
      (_m, inner) => {
        const fence = "```";
        return `\n\n${fence}\n${inner.trim()}\n${fence}\n\n`;
      },
    )
    .replace(/<br\s*\/?>(?=\s*<\/?)/gi, "\n")
    .replace(/<br\s*\/?>(?!\n)/gi, "\n")
    .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, "$1\n\n")
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "- $1\n")
    .replace(/<ul[^>]*>([\s\S]*?)<\/ul>/gi, "$1\n")
    .replace(/<ol[^>]*>([\s\S]*?)<\/ol>/gi, (match) => {
      let index = 0;
      return match.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_li, inner) => {
        index += 1;
        return `${index}. ${inner}\n`;
      });
    });

  markdown = markdown
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return markdown;
};

const isAgentContentFormat = (value: unknown): value is AgentContentFormat =>
  value === "html" ||
  value === "markdown" ||
  value === "text" ||
  value === "json";

export const detectAgentContentFormat = (value: string): AgentContentFormat => {
  const trimmed = value.trim();
  if (!trimmed) {
    return "text";
  }

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      JSON.parse(trimmed);
      return "json";
    } catch {
      // fall through to other heuristics
    }
  }

  if (HTML_TAG_REGEX.test(trimmed)) {
    return "html";
  }

  if (trimmed.includes("```") || MARKDOWN_HEADING_REGEX.test(trimmed)) {
    return "markdown";
  }

  if (MARKDOWN_LINK_REGEX.test(trimmed)) {
    return "markdown";
  }

  return "text";
};

export const normalizeAgentContent = (
  input: AgentContent | string | null | undefined,
): AgentContent => {
  if (input === null || input === undefined) {
    return { content: "", format: "text", metadata: null };
  }

  if (typeof input === "string") {
    const trimmed = input.trim();
    return {
      content: trimmed,
      format: detectAgentContentFormat(trimmed),
      metadata: null,
    };
  }

  const candidate = input as Partial<AgentContent>;
  const rawContent =
    typeof candidate.content === "string"
      ? candidate.content
      : candidate.content !== undefined
        ? JSON.stringify(candidate.content)
        : "";
  const safeContent = rawContent.trim();
  const format = isAgentContentFormat(candidate.format)
    ? candidate.format
    : detectAgentContentFormat(safeContent);

  return {
    content: safeContent,
    format,
    metadata: candidate.metadata ?? null,
  } as AgentContent;
};

export const renderAgentContent = (
  input: AgentContent | string | null | undefined,
): RenderedAgentContent => {
  const agent = normalizeAgentContent(input);

  let html = "";
  switch (agent.format) {
    case "html":
      html = agent.content;
      break;
    case "markdown":
      html = markdownToHtml(agent.content);
      break;
    case "json":
      html = jsonToHtml(agent.content);
      break;
    case "text":
    default:
      html = textToHtml(agent.content);
      break;
  }

  const sanitized = DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
  const cleanedHtml = sanitizeListStructure(sanitized);
  const plainText = htmlToPlainText(cleanedHtml);
  const markdown =
    agent.format === "markdown"
      ? agent.content.trim()
      : htmlToBasicMarkdown(cleanedHtml);

  return {
    agent,
    html: cleanedHtml,
    plainText,
    markdown,
  };
};
