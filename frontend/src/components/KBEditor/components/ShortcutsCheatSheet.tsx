import React from "react";
import {
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalCloseButton,
  ModalBody,
  ModalFooter,
  Button,
  Table,
  Thead,
  Tbody,
  Tr,
  Th,
  Td,
  useColorModeValue,
} from "@chakra-ui/react";

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

const ShortcutsCheatSheet: React.FC<Props> = ({ isOpen, onClose }) => {
  const headerBg = useColorModeValue("gray.50", "gray.700");
  return (
    <Modal isOpen={isOpen} onClose={onClose} size="lg">
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>Keyboard Shortcuts</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Table size="sm" variant="simple">
            <Thead bg={headerBg}>
              <Tr>
                <Th>Shortcut</Th>
                <Th>Action</Th>
              </Tr>
            </Thead>
            <Tbody>
              <Tr>
                <Td>Cmd/Ctrl + Shift + I</Td>
                <Td>Toggle Incident Mode</Td>
              </Tr>
              <Tr>
                <Td>Cmd/Ctrl + Shift + R</Td>
                <Td>Research Selection</Td>
              </Tr>
              <Tr>
                <Td>Cmd/Ctrl + Shift + T</Td>
                <Td>Troubleshoot</Td>
              </Tr>
              <Tr>
                <Td>Cmd/Ctrl + Shift + C</Td>
                <Td>Root Cause Analysis</Td>
              </Tr>
              <Tr>
                <Td>Cmd/Ctrl + Shift + K</Td>
                <Td>Generate KB-IT</Td>
              </Tr>
              <Tr>
                <Td>Cmd/Ctrl + Shift + S</Td>
                <Td>Open Snippets</Td>
              </Tr>
              <Tr>
                <Td>?</Td>
                <Td>Open this Cheat Sheet</Td>
              </Tr>
            </Tbody>
          </Table>
        </ModalBody>
        <ModalFooter>
          <Button onClick={onClose}>Close</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export default ShortcutsCheatSheet;
