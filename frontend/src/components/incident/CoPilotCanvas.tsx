import React, { useCallback } from "react";
import { VariableSizeList as List } from "react-window";
import { Box } from "@chakra-ui/react";

/**
 * CoPilotCanvas renders incident-mode blocks using windowing virtualization.
 * Only the subset of blocks visible in the viewport are mounted at any time,
 * keeping large numbers of blocks/highlights cheap to render.
 */

export interface Highlight {
  start: number;
  end: number;
  color: string;
}

export interface TextBlockElement {
  id: string;
  text: string;
  highlights?: Highlight[];
}

export type CanvasElement = TextBlockElement; // Extendable for diagrams etc.

interface CoPilotCanvasProps {
  elements: CanvasElement[];
  width: number;
  height: number;
  /** Estimated height for each block */
  itemHeight?: number;
}

const renderTextWithHighlights = (
  text: string,
  highlights?: Highlight[],
): React.ReactNode => {
  if (!highlights || highlights.length === 0) return text;
  const sorted = [...highlights].sort((a, b) => a.start - b.start);
  const parts: React.ReactNode[] = [];
  let last = 0;
  sorted.forEach((h, idx) => {
    if (h.start > last) {
      parts.push(text.slice(last, h.start));
    }
    parts.push(
      <mark key={idx} style={{ backgroundColor: h.color }}>
        {text.slice(h.start, h.end)}
      </mark>,
    );
    last = h.end;
  });
  if (last < text.length) {
    parts.push(text.slice(last));
  }
  return parts;
};

const TextBlock: React.FC<{ block: TextBlockElement }> = ({ block }) => (
  <Box as="pre" whiteSpace="pre-wrap" fontFamily="monospace" p={2}>
    {renderTextWithHighlights(block.text, block.highlights)}
  </Box>
);

const CoPilotCanvas: React.FC<CoPilotCanvasProps> = ({
  elements,
  width,
  height,
  itemHeight = 200,
}) => {
  const getItemSize = useCallback(() => itemHeight, [itemHeight]);

  return (
    <List
      height={height}
      itemCount={elements.length}
      itemSize={getItemSize}
      width={width}
      overscanCount={3}
    >
      {({ index, style }) => {
        const element = elements[index];
        return (
          <Box style={style} key={element.id} width="100%">
            <TextBlock block={element} />
          </Box>
        );
      }}
    </List>
  );
};

export default CoPilotCanvas;
