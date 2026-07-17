import React, { useState, useMemo } from "react";
import {
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalCloseButton,
  ModalBody,
  Box,
  Tabs,
  TabList,
  TabPanels,
  Tab,
  TabPanel,
  Input,
  InputGroup,
  InputLeftElement,
  VStack,
  HStack,
  Text,
  Badge,
  Button,
  Icon,
  SimpleGrid,
  Heading,
  Collapse,
  useColorModeValue,
  Kbd,
  Divider,
  Fade,
  ScaleFade,
  IconButton,
  Tooltip,
  Flex,
  Spacer,
} from "@chakra-ui/react";
import {
  SearchIcon,
  ChevronRightIcon,
  ExternalLinkIcon,
} from "@chakra-ui/icons";
import { FaQuestionCircle, FaRocket, FaLightbulb } from "react-icons/fa";
import {
  helpCategories,
  searchFeatures,
  HelpCategory,
  HelpFeature,
} from "../utils/helpContent";

interface HelpModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTryFeature?: (action: string) => void;
}

const HelpModal: React.FC<HelpModalProps> = ({
  isOpen,
  onClose,
  onTryFeature,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState(0);
  const [expandedFeatures, setExpandedFeatures] = useState<Set<string>>(
    new Set(),
  );

  // Colors
  const bgColor = useColorModeValue("white", "gray.800");
  const borderColor = useColorModeValue("gray.200", "gray.600");
  const cardBg = useColorModeValue("gray.50", "gray.700");
  const cardHoverBg = useColorModeValue("gray.100", "gray.600");
  const headingColor = useColorModeValue("gray.700", "gray.100");
  const textColor = useColorModeValue("gray.600", "gray.300");
  const accentColor = useColorModeValue("blue.500", "blue.300");
  const tabBg = useColorModeValue("gray.50", "gray.700");
  const tabActiveBg = useColorModeValue("blue.500", "blue.600");
  const tabActiveColor = useColorModeValue("white", "white");
  const tabInactiveColor = useColorModeValue("gray.600", "gray.400");
  const searchBg = useColorModeValue("white", "gray.700");
  const kbdBg = useColorModeValue("gray.100", "gray.600");
  const tipBg = useColorModeValue("blue.50", "blue.900");
  const tipBorder = useColorModeValue("blue.200", "blue.600");

  // Search results
  const searchResults = useMemo(() => {
    if (!searchQuery) return null;
    return searchFeatures(searchQuery);
  }, [searchQuery]);

  // Toggle feature expansion
  const toggleFeature = (featureId: string) => {
    const newExpanded = new Set(expandedFeatures);
    if (newExpanded.has(featureId)) {
      newExpanded.delete(featureId);
    } else {
      newExpanded.add(featureId);
    }
    setExpandedFeatures(newExpanded);
  };

  // Handle try feature
  const handleTryFeature = (action: string) => {
    onClose();
    if (onTryFeature) {
      setTimeout(() => onTryFeature(action), 300);
    }
  };

  // Render a single feature card
  const renderFeatureCard = (
    feature: HelpFeature,
    categoryIcon?: React.ElementType,
  ) => {
    const isExpanded = expandedFeatures.has(feature.id);
    const FeatureIcon = feature.icon || categoryIcon || FaLightbulb;

    return (
      <Box
        key={feature.id}
        p={4}
        bg={cardBg}
        borderRadius="lg"
        borderWidth="1px"
        borderColor={borderColor}
        transition="all 0.2s"
        cursor="pointer"
        onClick={() => toggleFeature(feature.id)}
        minH="120px"
        overflow="hidden"
        _hover={{
          bg: cardHoverBg,
          transform: "translateY(-2px)",
          boxShadow: "md",
        }}
      >
        <HStack spacing={3} align="flex-start">
          <Icon
            as={FeatureIcon}
            color={accentColor}
            boxSize={5}
            mt={1}
            flexShrink={0}
          />
          <VStack align="stretch" flex={1} spacing={2}>
            <Flex
              justify="space-between"
              align="flex-start"
              wrap="wrap"
              gap={2}
            >
              <Heading size="sm" color={headingColor} flex="1" minW="150px">
                {feature.title}
              </Heading>
              {feature.shortcut && (
                <HStack spacing={1} flexShrink={0} flexWrap="wrap">
                  {feature.shortcut.split("+").map((key, idx) => (
                    <React.Fragment key={idx}>
                      {idx > 0 && (
                        <Text fontSize="xs" color={textColor}>
                          +
                        </Text>
                      )}
                      <Kbd
                        bg={kbdBg}
                        fontSize="xs"
                        px={2}
                        py={1}
                        whiteSpace="nowrap"
                      >
                        {key.trim()}
                      </Kbd>
                    </React.Fragment>
                  ))}
                </HStack>
              )}
            </Flex>

            <Text fontSize="sm" color={textColor}>
              {feature.description}
            </Text>

            <Collapse in={isExpanded} animateOpacity>
              <VStack align="stretch" spacing={3} mt={3}>
                {feature.howTo && (
                  <Box>
                    <Text
                      fontSize="xs"
                      fontWeight="bold"
                      color={accentColor}
                      mb={1}
                    >
                      How to use:
                    </Text>
                    <Text fontSize="sm" color={textColor}>
                      {feature.howTo}
                    </Text>
                  </Box>
                )}

                {feature.tips && feature.tips.length > 0 && (
                  <Box
                    p={3}
                    bg={tipBg}
                    borderRadius="md"
                    borderWidth="1px"
                    borderColor={tipBorder}
                  >
                    <HStack spacing={2} mb={2}>
                      <Icon as={FaLightbulb} color={accentColor} boxSize={3} />
                      <Text fontSize="xs" fontWeight="bold" color={accentColor}>
                        Pro Tips
                      </Text>
                    </HStack>
                    <VStack align="stretch" spacing={1}>
                      {feature.tips.map((tip, idx) => (
                        <Text key={idx} fontSize="xs" color={textColor}>
                          • {tip}
                        </Text>
                      ))}
                    </VStack>
                  </Box>
                )}

                {feature.action && (
                  <Button
                    size="sm"
                    colorScheme="blue"
                    variant="outline"
                    leftIcon={<Icon as={FaRocket} />}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleTryFeature(feature.action!);
                    }}
                  >
                    Try it now
                  </Button>
                )}
              </VStack>
            </Collapse>

            <HStack justify="flex-end">
              <Icon
                as={ChevronRightIcon}
                boxSize={4}
                color={textColor}
                transform={isExpanded ? "rotate(90deg)" : "rotate(0)"}
                transition="transform 0.2s"
              />
            </HStack>
          </VStack>
        </HStack>
      </Box>
    );
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="full">
      <ModalOverlay backdropFilter="blur(4px)" />
      <ModalContent maxW="1200px" mx="auto" my={8} bg={bgColor}>
        <ModalHeader>
          <HStack spacing={3}>
            <Icon as={FaQuestionCircle} color={accentColor} boxSize={6} />
            <Heading size="lg">KB Dojo Help Guide</Heading>
          </HStack>
        </ModalHeader>
        <ModalCloseButton />

        <ModalBody pb={6}>
          <VStack spacing={4} align="stretch">
            {/* Search Bar */}
            <InputGroup size="lg">
              <InputLeftElement pointerEvents="none">
                <SearchIcon color="gray.400" />
              </InputLeftElement>
              <Input
                placeholder="Search for features, shortcuts, or tips..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                bg={searchBg}
                borderRadius="full"
                focusBorderColor={accentColor}
              />
            </InputGroup>

            {/* Search Results or Categories */}
            {searchQuery && searchResults ? (
              <VStack align="stretch" spacing={3}>
                <HStack>
                  <Text fontSize="sm" color={textColor}>
                    Found {searchResults.length} result
                    {searchResults.length !== 1 ? "s" : ""}
                  </Text>
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => setSearchQuery("")}
                  >
                    Clear search
                  </Button>
                </HStack>
                <SimpleGrid columns={{ base: 1, md: 2, lg: 2 }} spacing={4}>
                  {searchResults.map((feature) => renderFeatureCard(feature))}
                </SimpleGrid>
              </VStack>
            ) : (
              <Tabs
                index={selectedCategory}
                onChange={setSelectedCategory}
                variant="unstyled"
              >
                <TabList
                  overflowX="auto"
                  overflowY="hidden"
                  pb={2}
                  gap={2}
                  css={{
                    "&::-webkit-scrollbar": {
                      height: "4px",
                    },
                    "&::-webkit-scrollbar-track": {
                      background: "transparent",
                    },
                    "&::-webkit-scrollbar-thumb": {
                      background: "#888",
                      borderRadius: "2px",
                    },
                  }}
                >
                  {helpCategories.map((category, idx) => (
                    <Tab
                      key={category.id}
                      whiteSpace="nowrap"
                      px={4}
                      py={2}
                      borderRadius="md"
                      bg={
                        selectedCategory === idx ? tabActiveBg : "transparent"
                      }
                      color={
                        selectedCategory === idx
                          ? tabActiveColor
                          : tabInactiveColor
                      }
                      fontWeight={
                        selectedCategory === idx ? "semibold" : "normal"
                      }
                      _hover={{
                        bg: selectedCategory === idx ? tabActiveBg : tabBg,
                      }}
                      _selected={{
                        bg: tabActiveBg,
                        color: tabActiveColor,
                      }}
                      transition="all 0.2s"
                    >
                      <HStack spacing={2}>
                        <Icon as={category.icon} />
                        <Text>{category.title}</Text>
                      </HStack>
                    </Tab>
                  ))}
                </TabList>

                <TabPanels>
                  {helpCategories.map((category) => (
                    <TabPanel key={category.id} px={0}>
                      <VStack align="stretch" spacing={4}>
                        <Text color={textColor} fontSize="sm">
                          {category.description}
                        </Text>
                        <SimpleGrid
                          columns={{ base: 1, md: 2, lg: 2 }}
                          spacing={4}
                        >
                          {category.features.map((feature) =>
                            renderFeatureCard(feature, category.icon),
                          )}
                        </SimpleGrid>
                      </VStack>
                    </TabPanel>
                  ))}
                </TabPanels>
              </Tabs>
            )}

            {/* Quick Tips Footer */}
            <Divider />
            <Flex justify="center" wrap="wrap" gap={4} py={2}>
              <HStack spacing={2}>
                <Kbd bg={kbdBg} px={2} py={1}>
                  ?
                </Kbd>
                <Text fontSize="xs" color={textColor}>
                  Show shortcuts
                </Text>
              </HStack>
              <HStack spacing={2}>
                <Text fontSize="xs" color={textColor}>
                  Select text for AI tools
                </Text>
              </HStack>
              <HStack spacing={2}>
                <Kbd bg={kbdBg} px={2} py={1}>
                  Esc
                </Kbd>
                <Text fontSize="xs" color={textColor}>
                  Close dialogs
                </Text>
              </HStack>
            </Flex>
          </VStack>
        </ModalBody>
      </ModalContent>
    </Modal>
  );
};

export default HelpModal;
