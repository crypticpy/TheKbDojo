// src/components/toolbar/useToolbarTheme.ts
import { useColorModeValue } from "@chakra-ui/react";

export interface ToolbarTheme {
  bg: string;
  borderColor: string;
  normalBgColor: string;
  hoverBgColor: string;
  iconColor: string;
  hoverIconColor: string;
  dividerColor: string;
  normalShadow: string;
  hoverShadow: string;
}

// Shared theme colors/shadows used across every toolbar button group.
export function useToolbarTheme(isAmbient: boolean): ToolbarTheme {
  const bg = useColorModeValue(
    isAmbient ? "rgba(247, 250, 252, 0.8)" : "rgba(247, 250, 252, 0.9)",
    isAmbient ? "rgba(26, 32, 44, 0.8)" : "rgba(30, 35, 45, 0.9)",
  );

  const borderColor = useColorModeValue(
    isAmbient ? "rgba(226, 232, 240, 0.6)" : "rgba(226, 232, 240, 0.7)",
    isAmbient ? "rgba(74, 85, 104, 0.6)" : "rgba(74, 85, 104, 0.7)",
  );

  const normalBgColor = useColorModeValue(
    isAmbient ? "rgba(240, 240, 240, 0.5)" : "rgba(240, 240, 240, 0.8)",
    isAmbient ? "rgba(45, 55, 72, 0.5)" : "rgba(45, 55, 72, 0.8)",
  );

  const hoverBgColor = useColorModeValue(
    "rgba(66, 153, 225, 0.85)",
    "rgba(66, 153, 225, 0.85)",
  );

  const iconColor = useColorModeValue("gray.700", "gray.200");
  const hoverIconColor = useColorModeValue("white", "white");

  const dividerColor = useColorModeValue(
    isAmbient ? "rgba(226, 232, 240, 0.3)" : "rgba(226, 232, 240, 0.4)",
    isAmbient ? "rgba(74, 85, 104, 0.3)" : "rgba(74, 85, 104, 0.4)",
  );

  const normalShadow = "0 1px 2px rgba(0, 0, 0, 0.05)";
  const hoverShadow = "0 2px 4px rgba(0, 0, 0, 0.1)";

  return {
    bg,
    borderColor,
    normalBgColor,
    hoverBgColor,
    iconColor,
    hoverIconColor,
    dividerColor,
    normalShadow,
    hoverShadow,
  };
}
