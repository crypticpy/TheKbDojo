import React from "react";
import {
  Box,
  Button,
  ButtonGroup,
  Divider,
  Flex,
  Text,
  VStack,
  useColorModeValue,
} from "@chakra-ui/react";
import { ImprovementVersion } from "../../types";
import { RenderedAgentContent } from "../../utils/agentContent";

export interface RenderedImprovementVersion extends ImprovementVersion {
  rendered: RenderedAgentContent;
}

interface ImprovementVersionsProps {
  renderedImprovementVersions: RenderedImprovementVersion[];
  selectedVersionId?: string;
  onVersionSelect: (versionId: string) => void;
}

/** Renders the "Choose an improvement version" toggle + version cards. */
const ImprovementVersions: React.FC<ImprovementVersionsProps> = ({
  renderedImprovementVersions,
  selectedVersionId,
  onVersionSelect,
}) => {
  return (
    <Box mb={4}>
      <Flex justify="space-between" align="center" mb={4}>
        <Text fontWeight="semibold">Choose an improvement version:</Text>
        <ButtonGroup size="sm" isAttached variant="outline">
          <Button
            onClick={() => onVersionSelect("concise")}
            colorScheme={selectedVersionId === "concise" ? "blue" : "gray"}
            variant={selectedVersionId === "concise" ? "solid" : "outline"}
          >
            Concise
          </Button>
          <Button
            onClick={() => onVersionSelect("verbose")}
            colorScheme={selectedVersionId === "verbose" ? "blue" : "gray"}
            variant={selectedVersionId === "verbose" ? "solid" : "outline"}
          >
            Verbose
          </Button>
        </ButtonGroup>
      </Flex>

      {/* Display both versions */}
      <VStack spacing={4} align="stretch">
        {renderedImprovementVersions.map((version) => (
          <Box
            key={version.version_id}
            p={4}
            borderWidth="2px"
            borderRadius="md"
            borderColor={
              selectedVersionId === version.version_id
                ? useColorModeValue("blue.500", "blue.300")
                : "transparent"
            }
            bg={
              selectedVersionId === version.version_id
                ? useColorModeValue("blue.50", "blue.900")
                : useColorModeValue("gray.50", "gray.800")
            }
            opacity={selectedVersionId === version.version_id ? 1 : 0.6}
            transition="all 0.2s"
            cursor="pointer"
            onClick={() => onVersionSelect(version.version_id)}
            _hover={{
              borderColor: useColorModeValue("blue.300", "blue.500"),
              opacity: 1,
            }}
          >
            <Flex justify="space-between" align="center" mb={2}>
              <Text
                fontWeight="bold"
                color={
                  selectedVersionId === version.version_id
                    ? "blue.600"
                    : "inherit"
                }
                textTransform="capitalize"
              >
                {version.version_id} Version
              </Text>
              {selectedVersionId === version.version_id && (
                <Text fontSize="sm" color="blue.600">
                  ✓ Selected
                </Text>
              )}
            </Flex>
            <Box
              fontSize="sm"
              color={useColorModeValue("gray.700", "gray.300")}
              maxH="200px"
              overflowY="auto"
              dangerouslySetInnerHTML={{
                __html: version.rendered.html,
              }}
            />
          </Box>
        ))}
      </VStack>
      <Divider my={4} />
    </Box>
  );
};

export default ImprovementVersions;
