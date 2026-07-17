import React from "react";
import {
  Box,
  Tabs,
  TabList,
  TabPanels,
  Tab,
  TabPanel,
  Heading,
  Text,
  VStack,
  HStack,
  Button,
  Link,
  useColorModeValue,
  Badge,
  Tooltip,
  IconButton,
  useToast,
  Image,
} from "@chakra-ui/react";
import { CopyIcon } from "@chakra-ui/icons";
import { IncidentData, IncidentAnalysis } from "./types";
import dynamic from "next/dynamic";
import VirtualizedLogView from "./VirtualizedLogView";

interface IncidentPanelProps {
  incident: IncidentData;
  analysis?: IncidentAnalysis;
  onResearch?: (query: string, contextText: string) => void;
  onDeepResearch?: (query: string, contextText: string) => void;
  onTroubleshoot?: (fullContent: string) => void;
  onRootCause?: (issueDescription: string, fullContent: string) => void;
  onCreateKB?: (fullContent: string) => void;
}

const IncidentPanel: React.FC<IncidentPanelProps> = ({
  incident,
  analysis,
  onResearch,
  onDeepResearch,
  onTroubleshoot,
  onRootCause,
  onCreateKB,
}) => {
  const logBg = useColorModeValue("gray.50", "gray.900");
  const logBorder = useColorModeValue("gray.200", "gray.700");
  const toast = useToast();
  const action = (
    type: "research" | "deep" | "troubleshoot" | "rca" | "kb",
  ) => {
    const selection =
      (typeof window !== "undefined"
        ? window.getSelection()?.toString()
        : "") || "";
    // Connector-fetched incidents carry a server-built, delimited context
    // block (notes included, length-capped); locally pasted ones don't.
    const context =
      (incident.metadata?.context_text as string | undefined) ||
      [incident.title, incident.description, incident.logs]
        .filter(Boolean)
        .join("\n\n");
    const issueDescription =
      selection || incident.title || incident.description.slice(0, 200);
    if (type === "research" && onResearch && selection)
      onResearch(selection, context);
    else if (type === "deep" && onDeepResearch && selection)
      onDeepResearch(selection, context);
    else if (type === "troubleshoot" && onTroubleshoot) onTroubleshoot(context);
    else if (type === "rca" && onRootCause)
      onRootCause(issueDescription, context);
    else if (type === "kb" && onCreateKB) onCreateKB(context);
  };

  return (
    <Box borderWidth="1px" borderRadius="md" overflow="hidden">
      <Box p={4} borderBottomWidth="1px">
        <Heading size="md">{incident.title}</Heading>
        <Text fontSize="sm" color="gray.500">
          ID: {incident.id} • Priority: {incident.priority} • Status:{" "}
          {incident.status}
        </Text>
        <HStack spacing={2} mt={3}>
          <Tooltip
            label={
              typeof window !== "undefined" &&
              !window.getSelection()?.toString()
                ? "Select text first"
                : ""
            }
            hasArrow
          >
            <Button
              size="sm"
              colorScheme="green"
              onClick={() => action("research")}
              isDisabled={!onResearch}
            >
              Research Selection
            </Button>
          </Tooltip>
          <Tooltip
            label={
              typeof window !== "undefined" &&
              !window.getSelection()?.toString()
                ? "Select text first"
                : ""
            }
            hasArrow
          >
            <Button
              size="sm"
              colorScheme="teal"
              onClick={() => action("deep")}
              isDisabled={!onDeepResearch}
            >
              Deep Research
            </Button>
          </Tooltip>
          <Button
            size="sm"
            colorScheme="purple"
            onClick={() => action("troubleshoot")}
            isDisabled={!onTroubleshoot}
          >
            Troubleshoot
          </Button>
          <Button
            size="sm"
            colorScheme="cyan"
            onClick={() => action("rca")}
            isDisabled={!onRootCause}
          >
            Root Cause
          </Button>
          <Button
            size="sm"
            colorScheme="orange"
            onClick={() => action("kb")}
            isDisabled={!onCreateKB}
          >
            Create KB
          </Button>
        </HStack>
      </Box>
      {analysis?.summary && (
        <Box
          p={4}
          borderBottomWidth="1px"
          bg={useColorModeValue("purple.50", "purple.900")}
        >
          <HStack justify="space-between" mb={2}>
            <Heading size="sm">AI Summary</Heading>
            <Tooltip label="Copy summary" placement="top" hasArrow>
              <IconButton
                aria-label="Copy summary"
                size="sm"
                variant="ghost"
                icon={<CopyIcon />}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(analysis.summary || "");
                    toast({
                      title: "Summary copied",
                      status: "success",
                      duration: 1500,
                    });
                  } catch {
                    toast({
                      title: "Copy failed",
                      status: "error",
                      duration: 2000,
                    });
                  }
                }}
              />
            </Tooltip>
          </HStack>
          <Text whiteSpace="pre-wrap">{analysis.summary}</Text>
        </Box>
      )}
      <Tabs variant="enclosed" colorScheme="purple">
        <TabList>
          <Tab>Overview</Tab>
          <Tab>Description</Tab>
          <Tab>Logs</Tab>
          <Tab>
            Notes <Badge ml={1}>{incident.notes?.length || 0}</Badge>
          </Tab>
          <Tab>
            Attachments{" "}
            <Badge ml={1}>{incident.attachments?.length || 0}</Badge>
          </Tab>
        </TabList>
        <TabPanels>
          <TabPanel>
            <VStack align="start" spacing={2}>
              <Text>
                <strong>Submitter:</strong> {incident.submitter.name}{" "}
                {incident.submitter.email && `(${incident.submitter.email})`}
              </Text>
              <Text>
                <strong>Created:</strong> {incident.created_at}
              </Text>
              <Text>
                <strong>Updated:</strong> {incident.updated_at}
              </Text>
            </VStack>
          </TabPanel>
          <TabPanel>
            <Text as="pre" whiteSpace="pre-wrap">
              {incident.description || "(empty)"}
            </Text>
          </TabPanel>
          <TabPanel>
            {incident.logs && incident.logs.length > 4000 ? (
              <VirtualizedLogView text={incident.logs} />
            ) : (
              <Box
                p={3}
                bg={logBg}
                borderWidth="1px"
                borderColor={logBorder}
                borderRadius="md"
              >
                <Text as="pre" whiteSpace="pre-wrap">
                  {incident.logs || "(no logs)"}
                </Text>
              </Box>
            )}
          </TabPanel>
          <TabPanel>
            <VStack align="stretch" spacing={3}>
              {(!incident.notes || incident.notes.length === 0) && (
                <Text color="gray.500">No notes</Text>
              )}
              {incident.notes?.map((n) => (
                <Box key={n.id} p={3} borderWidth="1px" borderRadius="md">
                  <HStack justify="space-between" mb={1}>
                    <Text fontSize="sm" color="gray.600">
                      {n.author}
                    </Text>
                    <Text fontSize="xs" color="gray.500">
                      {n.timestamp}
                    </Text>
                  </HStack>
                  <Badge mb={2}>{n.type}</Badge>
                  <Text as="pre" whiteSpace="pre-wrap">
                    {n.content}
                  </Text>
                </Box>
              ))}
            </VStack>
          </TabPanel>
          <TabPanel>
            <VStack align="stretch" spacing={3}>
              {(!incident.attachments || incident.attachments.length === 0) && (
                <Text color="gray.500">No attachments</Text>
              )}
              {incident.attachments?.map((a) => {
                const isImage = (a.content_type || "").startsWith("image");
                const isPdf = (a.content_type || "").includes("pdf");
                return (
                  <Box key={a.id} p={2} borderWidth="1px" borderRadius="md">
                    <HStack justify="space-between" mb={2}>
                      <Text>
                        {a.filename}{" "}
                        <Text as="span" color="gray.500" fontSize="sm">
                          ({a.content_type || "unknown"}, {a.size || 0} bytes)
                        </Text>
                      </Text>
                      {a.url && (
                        <Link href={a.url} color="blue.500" isExternal>
                          Download
                        </Link>
                      )}
                    </HStack>
                    {a.url && isImage && (
                      <Link href={a.url} isExternal>
                        <Image
                          src={a.url}
                          alt={a.filename}
                          maxH="200px"
                          objectFit="contain"
                          borderRadius="md"
                        />
                      </Link>
                    )}
                    {a.url && isPdf && (
                      <Box
                        borderWidth="1px"
                        borderRadius="md"
                        overflow="hidden"
                      >
                        <iframe
                          src={a.url}
                          style={{
                            width: "100%",
                            height: "360px",
                            border: "0",
                          }}
                          title={a.filename}
                        />
                      </Box>
                    )}
                  </Box>
                );
              })}
            </VStack>
          </TabPanel>
        </TabPanels>
      </Tabs>
    </Box>
  );
};

export default IncidentPanel;
