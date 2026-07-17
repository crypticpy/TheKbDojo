import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogOverlay,
  Button,
  FormControl,
  FormLabel,
  Input,
  Text,
  useToast,
} from "@chakra-ui/react";
import {
  ConnectorDescriptor,
  listConnectors,
  writeToConnector,
} from "../../../incident/utils/connectorApi";

interface PublishArticleActionProps {
  getArticle: () => { title: string; html: string };
  contentKey: unknown;
}

const PublishArticleAction: React.FC<PublishArticleActionProps> = ({
  getArticle,
  contentKey,
}) => {
  const [connector, setConnector] = useState<ConnectorDescriptor | null>(
    null,
  );
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [isPublishing, setIsPublishing] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const toast = useToast();

  useEffect(() => {
    let cancelled = false;
    listConnectors()
      .then((descriptors) => {
        if (cancelled) return;
        const match = descriptors.find(
          (d) => d.configured && d.capabilities.includes("write_kb"),
        );
        setConnector(match ?? null);
      })
      .catch(() => {
        if (!cancelled) setConnector(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Stable per content so retries/double-clicks against the same article
  // reuse the same correlation id and the backend write stays idempotent.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const correlationId = useMemo(() => crypto.randomUUID(), [contentKey]);

  if (!connector) {
    return null;
  }

  const openDialog = () => {
    setTitle(getArticle().title);
    setIsDialogOpen(true);
  };

  const closeDialog = () => {
    if (isPublishing) return;
    setIsDialogOpen(false);
  };

  const handlePublish = async () => {
    if (isPublishing) return;
    setIsPublishing(true);
    try {
      const { html } = getArticle();
      const result = await writeToConnector(connector.name, {
        title,
        body_html: html,
        correlation_id: correlationId,
      });
      setIsDialogOpen(false);
      toast({
        title: result.created
          ? "Draft created in ServiceNow"
          : "Already published",
        description: result.created
          ? `Created article ${result.external_id}.`
          : `An article for this content already exists: ${result.external_id}.`,
        status: "success",
        duration: 5000,
        isClosable: true,
      });
    } catch (error) {
      toast({
        title: "Publish failed",
        description: error instanceof Error ? error.message : String(error),
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <>
      <Button size="sm" onClick={openDialog} colorScheme="blue" variant="outline">
        Publish to {connector.title}
      </Button>

      <AlertDialog
        isOpen={isDialogOpen}
        leastDestructiveRef={cancelRef}
        onClose={closeDialog}
      >
        <AlertDialogOverlay>
          <AlertDialogContent>
            <AlertDialogHeader fontSize="lg" fontWeight="bold">
              Publish to {connector.title}
            </AlertDialogHeader>

            <AlertDialogBody>
              <FormControl mb={3}>
                <FormLabel>Title</FormLabel>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  isDisabled={isPublishing}
                />
              </FormControl>
              <Text fontSize="sm">
                This will create a draft article on {connector.write_target}.
              </Text>
            </AlertDialogBody>

            <AlertDialogFooter>
              <Button ref={cancelRef} onClick={closeDialog} isDisabled={isPublishing}>
                Cancel
              </Button>
              <Button
                colorScheme="blue"
                onClick={handlePublish}
                ml={3}
                isLoading={isPublishing}
                isDisabled={isPublishing || !title.trim()}
              >
                Publish
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialogOverlay>
      </AlertDialog>
    </>
  );
};

export default PublishArticleAction;
