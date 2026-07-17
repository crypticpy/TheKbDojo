// src/lib/exporters.ts

import type { Editor } from "@tiptap/react";

// Filename generator: kb-export-YYYYMMDD-HHMM.ext
export function buildFilename(ext: string): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const min = String(now.getMinutes()).padStart(2, "0");
  return `kb-export-${yyyy}${mm}${dd}-${hh}${min}.${ext}`;
}

export function getEditorHTML(editor: Editor | null): string {
  if (!editor) return "";
  try {
    return editor.getHTML();
  } catch {
    return "";
  }
}

export function triggerDownload(
  data: BlobPart | Blob,
  mime: string,
  filename: string,
): void {
  if (typeof window === "undefined") return;
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function exportAsHTML(editor: Editor | null): Promise<void> {
  const html = getEditorHTML(editor);
  const filename = buildFilename("html");
  triggerDownload(html, "text/html;charset=utf-8", filename);
}

export async function htmlToMarkdown(html: string): Promise<string> {
  // Dynamic import to avoid SSR issues and missing type defs
  const mod: any = await import("turndown");
  const TurndownService = mod.default || mod;
  const service = new TurndownService({
    headingStyle: "atx",
    codeBlockStyle: "fenced",
  });
  return service.turndown(html);
}

export async function exportAsMarkdown(editor: Editor | null): Promise<void> {
  const html = getEditorHTML(editor);
  const md = await htmlToMarkdown(html);
  const filename = buildFilename("md");
  triggerDownload(md, "text/markdown;charset=utf-8", filename);
}

export function htmlToTextWithLinks(html: string): string {
  if (typeof window === "undefined") return "";
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  const lines: string[] = [];

  const walk = (node: Node, acc: string[]): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent || "").replace(/\s+/g, " ");
      if (text) acc.push(text);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    if (el.tagName === "BR") {
      acc.push("\n");
      return;
    }
    if (el.tagName === "A") {
      const text = (el.textContent || "").trim();
      const href = el.getAttribute("href") || "";
      if (text && href) {
        acc.push(`${text} (${href})`);
      } else if (text) {
        acc.push(text);
      }
      return;
    }
    if (["P", "DIV", "LI"].includes(el.tagName)) {
      const inner: string[] = [];
      if (el.tagName === "LI") inner.push("• ");
      el.childNodes.forEach((child) => walk(child, inner));
      lines.push(inner.join(" ").replace(/ +\n/g, "\n").trim());
      if (el.tagName !== "LI") lines.push(""); // blank line between paragraphs
      return;
    }
    // Headings: treat like paragraphs
    if (/H[1-6]/.test(el.tagName)) {
      const inner: string[] = [];
      el.childNodes.forEach((child) => walk(child, inner));
      lines.push(inner.join(" ").trim());
      lines.push("");
      return;
    }
    // Default: recurse children
    el.childNodes.forEach((child) => walk(child, acc));
  };

  doc.body.childNodes.forEach((n) => walk(n, []));
  const out = lines.join("\n");
  return out.replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

export async function exportAsText(editor: Editor | null): Promise<void> {
  const html = getEditorHTML(editor);
  const txt = htmlToTextWithLinks(html);
  const filename = buildFilename("txt");
  triggerDownload(txt, "text/plain;charset=utf-8", filename);
}

// DOCX export
import {
  Document,
  ExternalHyperlink,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from "docx";

function elementToParagraphs(el: HTMLElement): Paragraph[] {
  const paragraphs: Paragraph[] = [];

  const buildRuns = (
    node: Node,
    runs: (TextRun | ExternalHyperlink | TextRun)[] = [],
  ): (TextRun | ExternalHyperlink | TextRun)[] => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent || "").replace(/\s+/g, " ");
      if (text) runs.push(new TextRun({ text }));
      return runs;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return runs;
    const el = node as HTMLElement;
    const tag = el.tagName;

    if (tag === "BR") {
      runs.push(new TextRun({ break: 1 }));
      return runs;
    }

    if (tag === "A") {
      const href = el.getAttribute("href") || "";
      const text = (el.textContent || "").trim() || href;
      if (href) {
        runs.push(
          new ExternalHyperlink({
            link: href,
            children: [new TextRun({ text, style: "Hyperlink" })],
          }),
        );
      } else {
        runs.push(new TextRun({ text }));
      }
      return runs;
    }

    // Basic inline formatting
    const inlineChildren = Array.from(el.childNodes);
    if (["STRONG", "B", "EM", "I", "U", "S", "CODE"].includes(tag)) {
      inlineChildren.forEach((child) => {
        if (child.nodeType === Node.TEXT_NODE) {
          const t = (child.textContent || "").replace(/\s+/g, " ");
          if (!t) return;
          const base = { text: t };
          switch (tag) {
            case "STRONG":
            case "B":
              runs.push(new TextRun({ ...base, bold: true }));
              break;
            case "EM":
            case "I":
              runs.push(new TextRun({ ...base, italics: true }));
              break;
            case "U":
              runs.push(new TextRun({ ...base, underline: {} }));
              break;
            case "S":
              runs.push(new TextRun({ ...base, strike: true }));
              break;
            case "CODE":
              runs.push(
                new TextRun({ ...base, font: { name: "Courier New" } }),
              );
              break;
            default:
              runs.push(new TextRun(base));
          }
        } else {
          buildRuns(child, runs);
        }
      });
      return runs;
    }

    inlineChildren.forEach((child) => buildRuns(child, runs));
    return runs;
  };

  const processBlock = (block: HTMLElement) => {
    const tag = block.tagName;

    // Headings
    if (/H[1-6]/.test(tag)) {
      const level = Number(tag[1]) as 1 | 2 | 3 | 4 | 5 | 6;
      const runs = buildRuns(block, []);
      paragraphs.push(
        new Paragraph({
          children: runs,
          heading:
            level === 1
              ? HeadingLevel.HEADING_1
              : level === 2
                ? HeadingLevel.HEADING_2
                : level === 3
                  ? HeadingLevel.HEADING_3
                  : level === 4
                    ? HeadingLevel.HEADING_4
                    : level === 5
                      ? HeadingLevel.HEADING_5
                      : HeadingLevel.HEADING_6,
        }),
      );
      return;
    }

    if (tag === "P" || tag === "DIV") {
      const runs = buildRuns(block, []);
      paragraphs.push(new Paragraph({ children: runs }));
      return;
    }

    if (tag === "LI") {
      const runs = [new TextRun({ text: "• " }), ...buildRuns(block, [])];
      paragraphs.push(new Paragraph({ children: runs }));
      return;
    }

    if (tag === "UL" || tag === "OL") {
      Array.from(block.children).forEach((li) => {
        if ((li as HTMLElement).tagName === "LI")
          processBlock(li as HTMLElement);
      });
      return;
    }

    // Fallback: treat as paragraph
    const runs = buildRuns(block, []);
    paragraphs.push(new Paragraph({ children: runs }));
  };

  processBlock(el);
  return paragraphs;
}

export async function htmlToDocxBlob(html: string): Promise<Blob> {
  if (typeof window === "undefined") {
    // In SSR, return empty blob
    return new Blob([]);
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");
  const paragraphs: Paragraph[] = [];
  doc.body.childNodes.forEach((n) => {
    if (n.nodeType === Node.ELEMENT_NODE) {
      const ps = elementToParagraphs(n as HTMLElement);
      paragraphs.push(...ps);
    } else if (n.nodeType === Node.TEXT_NODE) {
      const t = (n.textContent || "").trim();
      if (t) paragraphs.push(new Paragraph({ children: [new TextRun(t)] }));
    }
  });
  const document = new Document({
    sections: [
      {
        properties: {},
        children: paragraphs.length ? paragraphs : [new Paragraph("")],
      },
    ],
  });
  const blob = await Packer.toBlob(document);
  return blob;
}

export async function exportAsDocx(editor: Editor | null): Promise<void> {
  const html = getEditorHTML(editor);
  const blob = await htmlToDocxBlob(html);
  const filename = buildFilename("docx");
  triggerDownload(
    blob,
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    filename,
  );
}

export async function exportAllFormats(editor: Editor | null): Promise<void[]> {
  return Promise.all([
    exportAsHTML(editor),
    exportAsMarkdown(editor),
    exportAsText(editor),
    exportAsDocx(editor),
  ]);
}
