import React from "react";
import {
  Box,
  Text,
  Badge,
  VStack,
  Button,
  Flex,
  Drawer,
  DrawerBody,
  DrawerHeader,
  DrawerOverlay,
  DrawerContent,
  DrawerCloseButton,
  useColorModeValue,
} from "@chakra-ui/react";
import { ResearchJob } from "../../types";
import ResearchJobItem from "./ResearchJobItem";

interface ResearchJobsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  researchJobs: Record<string, ResearchJob>;
  activeJobs: string[];
  completedJobs: string[];
  failedJobs: string[];
  onViewResults: (jobId: string) => void;
  /** Cancel a running job (WP-4.2). */
  onCancelJob: (jobId: string) => void;
  /** Remove a terminal job from the panel (WP-4.2). */
  onDismissJob: (jobId: string) => void;
}

const ResearchJobsPanel: React.FC<ResearchJobsPanelProps> = ({
  isOpen,
  onClose,
  researchJobs,
  activeJobs,
  completedJobs,
  failedJobs,
  onViewResults,
  onCancelJob,
  onDismissJob,
}) => {
  // Extract all color mode values at the component's top level to fix hook order issues
  const contentBg = useColorModeValue("white", "gray.800");
  const contentColor = useColorModeValue("gray.800", "white");
  const headerBg = useColorModeValue("gray.50", "gray.900");
  const blueBorderColor = useColorModeValue("blue.200", "blue.700");
  const greenBorderColor = useColorModeValue("green.200", "green.700");
  const redBorderColor = useColorModeValue("red.200", "red.700");
  const blueTextColor = useColorModeValue("blue.600", "blue.300");
  const greenTextColor = useColorModeValue("green.600", "green.300");
  const redTextColor = useColorModeValue("red.600", "red.300");

  const noJobs =
    activeJobs.length === 0 &&
    completedJobs.length === 0 &&
    failedJobs.length === 0;

  // Plain stacked cards (WP-4.3): job counts are small, so cards size to
  // their content and expanded search-query sections no longer clip.
  const renderSection = (
    title: string,
    colorScheme: string,
    textColor: string,
    borderColor: string,
    jobIds: string[],
    options: { cancellable?: boolean } = {},
  ) =>
    jobIds.length > 0 && (
      <Box>
        <Text
          fontWeight="bold"
          fontSize="lg"
          mb={3}
          color={textColor}
          borderBottomWidth="2px"
          borderColor={borderColor}
          pb={2}
          display="flex"
          alignItems="center"
        >
          {title}
          <Badge ml={2} colorScheme={colorScheme} fontSize="0.8em">
            {jobIds.length}
          </Badge>
        </Text>
        <VStack mt={4} spacing={0} align="stretch">
          {jobIds.map((jobId) => (
            <ResearchJobItem
              key={jobId}
              job={researchJobs[jobId]}
              onViewResults={() => onViewResults(jobId)}
              onJobsPanelClose={onClose}
              onCancel={
                options.cancellable ? () => onCancelJob(jobId) : undefined
              }
              onDismiss={() => onDismissJob(jobId)}
            />
          ))}
        </VStack>
      </Box>
    );

  return (
    <Drawer isOpen={isOpen} placement="right" onClose={onClose} size="md">
      <DrawerOverlay />
      <DrawerContent bg={contentBg} color={contentColor}>
        <DrawerCloseButton size="lg" />
        <DrawerHeader
          borderBottomWidth="1px"
          fontSize="xl"
          bg={headerBg}
          py={4}
        >
          <Flex align="center" gap={2}>
            <Text>Analysis Jobs</Text>
            <Badge ml={2} colorScheme="blue" fontSize="0.8em">
              {activeJobs.length + completedJobs.length + failedJobs.length}
            </Badge>
            {completedJobs.length + failedJobs.length > 0 && (
              <Button
                size="xs"
                variant="outline"
                ml="auto"
                mr={8}
                onClick={() =>
                  [...completedJobs, ...failedJobs].forEach(onDismissJob)
                }
              >
                Clear finished
              </Button>
            )}
          </Flex>
        </DrawerHeader>
        <DrawerBody p={4}>
          {noJobs ? (
            <VStack
              spacing={4}
              align="center"
              justify="center"
              h="100%"
              opacity={0.7}
            >
              <Text>No research jobs</Text>
              <Button
                size="sm"
                colorScheme="blue"
                onClick={() => {
                  onClose();
                  // Focus on the prompt input
                  const promptInput = document.querySelector(
                    'input[placeholder*="Instruct the AI"]',
                  );
                  if (promptInput) {
                    (promptInput as HTMLInputElement).focus();
                  }
                }}
              >
                Start Research
              </Button>
            </VStack>
          ) : (
            <VStack spacing={6} align="stretch">
              {renderSection(
                "In Progress",
                "blue",
                blueTextColor,
                blueBorderColor,
                activeJobs,
                { cancellable: true },
              )}
              {renderSection(
                "Completed Jobs",
                "green",
                greenTextColor,
                greenBorderColor,
                completedJobs,
              )}
              {renderSection(
                "Failed Jobs",
                "red",
                redTextColor,
                redBorderColor,
                failedJobs,
              )}
            </VStack>
          )}
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  );
};

export default ResearchJobsPanel;
