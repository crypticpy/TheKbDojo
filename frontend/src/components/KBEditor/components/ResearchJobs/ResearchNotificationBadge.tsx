import React from "react";
import { Badge, Text, Spinner, useColorModeValue } from "@chakra-ui/react";

interface ResearchNotificationBadgeProps {
  activeJobs: string[];
  completedJobs: string[];
  failedJobs: string[];
  onOpen: () => void;
}

const ResearchNotificationBadge: React.FC<ResearchNotificationBadgeProps> = ({
  activeJobs,
  completedJobs,
  failedJobs,
  onOpen,
}) => {
  const totalActive = activeJobs.length;
  const totalCompleted = completedJobs.length;
  const totalFailed = failedJobs.length;
  const total = totalActive + totalCompleted + totalFailed;

  if (total === 0) {
    return null;
  }

  // Determine badge appearance based on job status
  const getBadgeColorScheme = () => {
    if (totalActive > 0) {
      return "blue";
    }
    if (totalFailed > 0) {
      return "red";
    }
    return "green";
  };

  // Get text content based on status
  const getBadgeText = () => {
    if (totalActive > 0) {
      return `Analysis in progress: ${totalActive}`;
    }
    if (totalFailed > 0) {
      return `Analysis failed: ${totalFailed}`;
    }
    return `View completed jobs: ${totalCompleted}`;
  };

  return (
    <Badge
      position="fixed"
      bottom="64px" // clears the char-count pill anchored at the corner
      right="20px"
      colorScheme={getBadgeColorScheme()}
      py={2}
      px={3}
      borderRadius="md"
      cursor="pointer"
      onClick={onOpen}
      boxShadow="0 4px 6px rgba(0, 0, 0, 0.1), 0 1px 3px rgba(0, 0, 0, 0.08)"
      userSelect="none"
      fontSize="sm"
      fontWeight="bold"
      display="flex"
      alignItems="center"
      gap={2}
      _hover={{
        transform: "translateY(-2px)",
        boxShadow:
          "0 7px 14px rgba(0, 0, 0, 0.1), 0 3px 6px rgba(0, 0, 0, 0.08)",
      }}
      transition="all 0.2s ease-in-out"
      zIndex="tooltip"
    >
      {totalActive > 0 && <Spinner size="xs" speed="0.7s" thickness="2px" />}
      <Text>{getBadgeText()}</Text>
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M9 6L15 12L9 18"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </Badge>
  );
};

export default ResearchNotificationBadge;
