import React, { useEffect, useState } from "react";
import {
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalCloseButton,
  ModalBody,
  ModalFooter,
  Button,
  FormControl,
  FormLabel,
  Select,
  Checkbox,
  VStack,
} from "@chakra-ui/react";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const [diagramTheme, setDiagramTheme] = useState<"auto" | "light" | "dark">(
    "auto",
  );
  const [defaultIncludeSources, setDefaultIncludeSources] =
    useState<boolean>(true);
  const [defaultInsertMode, setDefaultInsertMode] = useState<
    "html" | "markdown" | "plain"
  >("html");

  useEffect(() => {
    try {
      const t = localStorage.getItem("diagram_theme");
      if (t === "light" || t === "dark" || t === "auto") setDiagramTheme(t);
      const s = localStorage.getItem("kb_sources_toggle");
      if (s !== null) setDefaultIncludeSources(s === "1");
      const m = localStorage.getItem("kb_insert_mode");
      if (m === "html" || m === "markdown" || m === "plain")
        setDefaultInsertMode(m);
    } catch {}
  }, [isOpen]);

  const handleSave = () => {
    try {
      localStorage.setItem("diagram_theme", diagramTheme);
      localStorage.setItem(
        "kb_sources_toggle",
        defaultIncludeSources ? "1" : "0",
      );
      localStorage.setItem("kb_insert_mode", defaultInsertMode);
    } catch {}
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="md">
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>Settings</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <VStack align="stretch" spacing={4}>
            <FormControl>
              <FormLabel>Diagram Theme (Mermaid)</FormLabel>
              <Select
                value={diagramTheme}
                onChange={(e) => setDiagramTheme(e.target.value as any)}
              >
                <option value="auto">Auto</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </Select>
            </FormControl>
            <FormControl>
              <Checkbox
                isChecked={defaultIncludeSources}
                onChange={(e) => setDefaultIncludeSources(e.target.checked)}
              >
                Include sources by default when inserting research
              </Checkbox>
            </FormControl>
            <FormControl>
              <FormLabel>Default Insert Mode</FormLabel>
              <Select
                value={defaultInsertMode}
                onChange={(e) => setDefaultInsertMode(e.target.value as any)}
              >
                <option value="html">HTML</option>
                <option value="markdown">Markdown</option>
                <option value="plain">Plain</option>
              </Select>
            </FormControl>
          </VStack>
        </ModalBody>
        <ModalFooter>
          <Button mr={3} onClick={onClose} variant="ghost">
            Cancel
          </Button>
          <Button colorScheme="blue" onClick={handleSave}>
            Save
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export default SettingsModal;
