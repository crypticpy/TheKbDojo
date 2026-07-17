import React, { useState } from "react";
import {
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalCloseButton,
  ModalBody,
  ModalFooter,
  Tabs,
  TabList,
  TabPanels,
  Tab,
  TabPanel,
  Button,
  Textarea,
  VStack,
  Alert,
  AlertIcon,
  Input,
  useToast,
} from "@chakra-ui/react";
import { IncidentData } from "./types";
import { useIncidentOperations } from "./hooks/useIncidentOperations";
import ConnectorSourcePicker from "./ConnectorSourcePicker";

interface IncidentInputModalProps {
  isOpen: boolean;
  onClose: () => void;
  onIncidentLoaded: (incident: IncidentData) => void;
}

const IncidentInputModal: React.FC<IncidentInputModalProps> = ({
  isOpen,
  onClose,
  onIncidentLoaded,
}) => {
  const [activeTab, setActiveTab] = useState<"local" | "connector">("local");
  const [localText, setLocalText] = useState("");
  const toast = useToast();
  const { isLoading, error, setError, parseLocalIncidentText } =
    useIncidentOperations();

  const handleLocalLoad = () => {
    if (!localText.trim()) {
      toast({
        title: "No content",
        description: "Paste incident text first.",
        status: "warning",
        duration: 2500,
      });
      return;
    }
    const incident = parseLocalIncidentText(localText);
    onIncidentLoaded(incident);
    onClose();
  };

  const handleLocalFile = async (file: File) => {
    const content = await file.text();
    setLocalText(content);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        setError(null);
        onClose();
      }}
      size="xl"
    >
      <ModalOverlay backdropFilter="blur(5px)" />
      <ModalContent>
        <ModalHeader>Load Incident</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Tabs
            index={activeTab === "local" ? 0 : 1}
            onChange={(i) => setActiveTab(i === 0 ? "local" : "connector")}
          >
            <TabList>
              <Tab>Load Incident</Tab>
              <Tab>External Source</Tab>
            </TabList>
            <TabPanels>
              <TabPanel>
                <VStack spacing={3} align="stretch">
                  <Textarea
                    placeholder="Paste incident description/logs here..."
                    value={localText}
                    onChange={(e) => setLocalText(e.target.value)}
                    minH="200px"
                  />
                  <Input
                    type="file"
                    accept=".txt,.log,.md,.json,.csv,.eml"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleLocalFile(f);
                    }}
                  />
                  <Button
                    colorScheme="purple"
                    onClick={handleLocalLoad}
                    isLoading={isLoading}
                  >
                    Load Incident
                  </Button>
                </VStack>
              </TabPanel>
              <TabPanel>
                <ConnectorSourcePicker
                  onIncidentLoaded={onIncidentLoaded}
                  onClose={onClose}
                  setError={setError}
                />
              </TabPanel>
            </TabPanels>
          </Tabs>
          {error && (
            <Alert status="error" mt={4}>
              <AlertIcon />
              {error}
            </Alert>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export default IncidentInputModal;
