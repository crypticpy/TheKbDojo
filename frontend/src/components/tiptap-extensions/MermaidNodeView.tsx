import React, { useEffect, useRef, useState } from "react";
import { NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import mermaid from "mermaid";

// Initialize mermaid
mermaid.initialize({
  startOnLoad: true,
  theme: "default",
  securityLevel: "loose",
  fontFamily: "inherit",
});

const MermaidNodeView: React.FC<NodeViewProps> = ({
  node,
  updateAttributes,
  extension,
}) => {
  const [svgCode, setSvgCode] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const diagramContent = node.attrs["data-diagram"] || node.textContent || "";

  useEffect(() => {
    if (!diagramContent) {
      return;
    }

    const renderMermaid = async () => {
      try {
        setError(null);
        const { svg } = await mermaid.render(
          `mermaid-${Date.now()}`,
          diagramContent,
        );
        setSvgCode(svg);
      } catch (err: any) {
        console.error("Mermaid rendering error:", err);
        setError(err.message || "Error rendering diagram");
      }
    };

    renderMermaid();
  }, [diagramContent]);

  const onCodeUpdate = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const { value } = e.target;
    updateAttributes({ "data-diagram": value });
  };

  return (
    <NodeViewWrapper className="mermaid-node-view">
      <div className="mermaid-wrapper" ref={containerRef}>
        {error ? (
          <div className="mermaid-error">
            <p>Diagram Error: {error}</p>
            <textarea
              value={diagramContent}
              onChange={onCodeUpdate}
              rows={5}
              placeholder="Enter Mermaid diagram code here"
              className="mermaid-editor"
            />
          </div>
        ) : svgCode ? (
          <div
            className="mermaid-render"
            dangerouslySetInnerHTML={{ __html: svgCode }}
            onClick={() => {
              // Allow editing on click if needed
              const isReadOnly = true; // Change this if you want to allow editing on click
              if (!isReadOnly) {
                updateAttributes({ "data-diagram": diagramContent });
              }
            }}
          />
        ) : (
          <textarea
            value={diagramContent}
            onChange={onCodeUpdate}
            rows={5}
            placeholder="Enter Mermaid diagram code here"
            className="mermaid-editor"
          />
        )}
      </div>
    </NodeViewWrapper>
  );
};

export default MermaidNodeView;
