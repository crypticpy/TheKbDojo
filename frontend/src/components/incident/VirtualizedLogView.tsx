import React, { useMemo } from "react";
import { VariableSizeList as List } from "react-window";
import { Box, useColorModeValue } from "@chakra-ui/react";

interface VirtualizedLogViewProps {
  text: string;
  height?: number;
}

const lineHeightPx = 18;

const VirtualizedLogView: React.FC<VirtualizedLogViewProps> = ({
  text,
  height = 360,
}) => {
  const lines = useMemo(() => text.split(/\r?\n/), [text]);
  const bg = useColorModeValue("gray.50", "gray.900");
  const border = useColorModeValue("gray.200", "gray.700");

  return (
    <Box p={0} borderWidth="1px" borderColor={border} borderRadius="md" bg={bg}>
      <List
        height={height}
        itemCount={lines.length}
        itemSize={() => lineHeightPx}
        width={"100%"}
        overscanCount={8}
      >
        {({ index, style }) => (
          <Box
            as="pre"
            key={index}
            style={style}
            m={0}
            px={3}
            whiteSpace="pre-wrap"
            fontFamily="monospace"
            fontSize="sm"
            lineHeight={`${lineHeightPx}px`}
          >
            {lines[index]}
          </Box>
        )}
      </List>
    </Box>
  );
};

export default VirtualizedLogView;
