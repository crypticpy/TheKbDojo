import React from "react";
import { Button, useColorModeValue, Tooltip } from "@chakra-ui/react";
import { FaTicketAlt } from "react-icons/fa";

interface IncidentModeToggleProps {
  isIncidentMode: boolean;
  toggleIncidentMode: () => void;
  isDisabled?: boolean;
}

/**
 * Toggle button to switch between standard mode and incident mode
 */
const IncidentModeToggle: React.FC<IncidentModeToggleProps> = ({
  isIncidentMode,
  toggleIncidentMode,
  isDisabled = false,
}) => {
  // Get appropriate colors based on current theme
  const bgColor = useColorModeValue("purple.500", "purple.600");
  const hoverBgColor = useColorModeValue("purple.600", "purple.700");
  const activeBgColor = useColorModeValue("purple.700", "purple.800");
  const textColor = useColorModeValue("white", "white");

  // Determine the button variant based on mode
  const buttonVariant = isIncidentMode ? "solid" : "outline";

  // Determine tooltip text based on mode
  const tooltipLabel = isIncidentMode
    ? "Exit Incident Mode and return to standard editing"
    : "Enter Incident Mode for specialized incident analysis";

  return (
    <Tooltip label={tooltipLabel} placement="top" hasArrow openDelay={500}>
      <Button
        onClick={toggleIncidentMode}
        colorScheme="purple"
        size="sm"
        leftIcon={<FaTicketAlt />}
        isActive={isIncidentMode}
        isDisabled={isDisabled}
        variant={buttonVariant}
        _hover={{
          bg: hoverBgColor,
          color: textColor,
          transform: "translateY(-1px)",
        }}
        _active={{
          bg: activeBgColor,
          color: textColor,
          transform: "translateY(0px)",
        }}
        transition="all 0.2s ease"
        position="relative"
        overflow="hidden"
      >
        {isIncidentMode ? "Exit Incident Mode" : "Incident Mode"}

        {/* Visual indicator animation when active */}
        {isIncidentMode && (
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background:
                "radial-gradient(circle, rgba(255,255,255,0.1) 0%, rgba(255,255,255,0) 70%)",
              animation: "pulse 2s infinite",
            }}
          />
        )}
      </Button>
    </Tooltip>
  );
};

export default IncidentModeToggle;
