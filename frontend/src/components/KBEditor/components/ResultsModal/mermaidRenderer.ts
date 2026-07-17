// Extracted from ResultsModal.tsx (WP-5.2 split) — Mermaid diagram processing.
// Behavior preserved exactly: securityLevel "strict" per WP-4.4, silent catch on error.

let mermaidLib: import("mermaid").Mermaid | null = null;

/**
 * Finds mermaid code blocks (rendered as <pre><code>, <pre class="mermaid">,
 * or fenced ```mermaid text) inside `container` and replaces them with
 * rendered mermaid diagrams. Mirrors the original inline effect from
 * ResultsModal.tsx verbatim, adapted to take the container element directly
 * instead of reading it off a ref.
 */
export async function renderMermaidDiagrams(
  container: HTMLElement,
  theme: "dark" | "default",
): Promise<void> {
  try {
    if (!mermaidLib) {
      const mod = await import("mermaid");
      mermaidLib = mod.default;
    }
    if (mermaidLib) {
      mermaidLib.initialize({
        startOnLoad: true,
        theme,
        securityLevel: "strict",
        fontFamily: "inherit",
      });
    }

    const mermaidTimestamp = Date.now();
    const createMermaidDiv = (html: string, id: string): HTMLDivElement => {
      const div = document.createElement("div");
      div.className = "mermaid";
      div.id = id;
      div.innerHTML = html;
      return div;
    };
    const codeBlocks = container.querySelectorAll(
      "pre code.language-mermaid",
    );
    codeBlocks.forEach((block, index) => {
      const mermaidDiv = createMermaidDiv(
        block.textContent || "",
        `mermaid-${mermaidTimestamp}-${index}`,
      );

      const preBlock = block.parentElement;
      if (preBlock && preBlock.parentElement) {
        preBlock.parentElement.replaceChild(mermaidDiv, preBlock);
      }
    });

    const preBlocks = container.querySelectorAll("pre.mermaid");
    preBlocks.forEach((preBlock, index) => {
      const mermaidDiv = createMermaidDiv(
        preBlock.textContent || "",
        `mermaid-pre-${mermaidTimestamp}-${index}`,
      );
      if (preBlock.parentElement) {
        preBlock.parentElement.replaceChild(mermaidDiv, preBlock);
      }
    });

    const mermaidCodeBlocks = container.querySelectorAll(
      'code[class*="mermaid"]',
    );
    mermaidCodeBlocks.forEach((block, index) => {
      if (
        !block.classList.contains("language-mermaid") &&
        block.parentElement &&
        (block.parentElement.tagName === "PRE" ||
          block.parentElement.tagName === "DIV")
      ) {
        const mermaidDiv = createMermaidDiv(
          block.textContent || "",
          `mermaid-alt-${mermaidTimestamp}-${index}`,
        );

        const parentBlock = block.parentElement;
        if (parentBlock && parentBlock.parentElement) {
          parentBlock.parentElement.replaceChild(mermaidDiv, parentBlock);
        }
      }
    });

    const contentHTML = container.innerHTML ?? "";
    if (
      contentHTML.includes("```mermaid") &&
      !contentHTML.includes('class="mermaid"')
    ) {
      const regex = /```mermaid\s([\s\S]*?)```/g;
      let match;
      let index = 0;
      let newHTML = contentHTML;

      while ((match = regex.exec(contentHTML)) !== null) {
        if (match[1]) {
          const mermaidDiv = createMermaidDiv(
            match[1],
            `mermaid-text-${mermaidTimestamp}-${index}`,
          ).outerHTML;
          newHTML = newHTML.replace(match[0], mermaidDiv);
          index++;
        }
      }

      if (newHTML !== contentHTML) {
        container.innerHTML = newHTML;
      }
    }

    if (mermaidLib) {
      mermaidLib.init(undefined, ".mermaid");
    }
  } catch (error) {}
}
