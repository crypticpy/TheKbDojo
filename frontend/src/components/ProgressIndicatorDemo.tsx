/**
 * ProgressIndicatorDemo.tsx
 *
 * Demo page showcasing different AI progress indicator options
 */

import React, { useState } from "react";
import {
  Box,
  VStack,
  HStack,
  Button,
  Text,
  Heading,
  useColorModeValue,
  Divider,
  Grid,
  GridItem,
  Card,
  CardBody,
  CardHeader,
} from "@chakra-ui/react";
import AIProgressIndicator from "./AIProgressIndicator";
import AIBrainProgress from "./AIBrainProgress";
import InlineAIProgress from "./InlineAIProgress";
import CompactNodeProgress from "./CompactNodeProgress";

type InlineVariant = "wave" | "dots" | "pulse";

const ProgressIndicatorDemo: React.FC = () => {
  const [activeDemo, setActiveDemo] = useState<string | null>(null);
  const [inlineVariant, setInlineVariant] = useState<InlineVariant>("dots");

  const bgColor = useColorModeValue("gray.50", "gray.900");
  const cardBg = useColorModeValue("white", "gray.800");

  const startDemo = (demoId: string, duration: number = 15000) => {
    setActiveDemo(demoId);
    setTimeout(() => {
      setActiveDemo(null);
    }, duration);
  };

  return (
    <Box bg={bgColor} minH="100vh" p={8}>
      <VStack spacing={8} maxW="1200px" mx="auto">
        <VStack spacing={2}>
          <Heading size="xl">AI Progress Indicator Options</Heading>
          <Text color="gray.600">
            Choose the perfect progress indicator for your AI operations
          </Text>
        </VStack>

        <Grid
          templateColumns="repeat(auto-fit, minmax(350px, 1fr))"
          gap={6}
          w="full"
        >
          {/* Option 1: Multi-Stage Pipeline */}
          <GridItem>
            <Card bg={cardBg} h="full">
              <CardHeader>
                <Heading size="md">Multi-Stage Pipeline</Heading>
              </CardHeader>
              <CardBody>
                <VStack spacing={4} align="stretch">
                  <Text fontSize="sm" color="gray.600">
                    Shows the different stages of AI processing with visual
                    progress through each stage. Perfect for complex operations
                    where users benefit from understanding the process.
                  </Text>
                  <Box>
                    <Text fontWeight="bold" fontSize="sm" mb={2}>
                      Best for:
                    </Text>
                    <Text fontSize="sm">• Deep research operations</Text>
                    <Text fontSize="sm">• Document analysis</Text>
                    <Text fontSize="sm">• Multi-step transformations</Text>
                  </Box>
                  <Button
                    colorScheme="blue"
                    onClick={() => startDemo("pipeline")}
                    isDisabled={activeDemo === "pipeline"}
                  >
                    {activeDemo === "pipeline" ? "Running Demo..." : "Try Demo"}
                  </Button>
                </VStack>
              </CardBody>
            </Card>
          </GridItem>

          {/* Option 2: AI Brain Pulse */}
          <GridItem>
            <Card bg={cardBg} h="full">
              <CardHeader>
                <Heading size="md">AI Brain Pulse</Heading>
              </CardHeader>
              <CardBody>
                <VStack spacing={4} align="stretch">
                  <Text fontSize="sm" color="gray.600">
                    An animated brain with pulsing neural connections. Visually
                    striking and emphasizes the AI &quot;thinking&quot; process.
                  </Text>
                  <Box>
                    <Text fontWeight="bold" fontSize="sm" mb={2}>
                      Best for:
                    </Text>
                    <Text fontSize="sm">• Creative writing tasks</Text>
                    <Text fontSize="sm">• Content generation</Text>
                    <Text fontSize="sm">• When you want to emphasize AI</Text>
                  </Box>
                  <Button
                    colorScheme="purple"
                    onClick={() => startDemo("brain")}
                    isDisabled={activeDemo === "brain"}
                  >
                    {activeDemo === "brain" ? "Running Demo..." : "Try Demo"}
                  </Button>
                </VStack>
              </CardBody>
            </Card>
          </GridItem>

          {/* Option 3: Inline Progress */}
          <GridItem>
            <Card bg={cardBg} h="full">
              <CardHeader>
                <Heading size="md">Inline Progress</Heading>
              </CardHeader>
              <CardBody>
                <VStack spacing={4} align="stretch">
                  <Text fontSize="sm" color="gray.600">
                    A subtle, non-intrusive progress indicator that integrates
                    seamlessly into the toolbar. Multiple animation styles
                    available.
                  </Text>
                  <Box>
                    <Text fontWeight="bold" fontSize="sm" mb={2}>
                      Best for:
                    </Text>
                    <Text fontSize="sm">• Quick operations</Text>
                    <Text fontSize="sm">• Toolbar integrations</Text>
                    <Text fontSize="sm">• Minimal UI disruption</Text>
                  </Box>
                  <HStack>
                    <Button
                      size="sm"
                      variant={inlineVariant === "wave" ? "solid" : "outline"}
                      onClick={() => setInlineVariant("wave" as InlineVariant)}
                    >
                      Wave
                    </Button>
                    <Button
                      size="sm"
                      variant={inlineVariant === "dots" ? "solid" : "outline"}
                      onClick={() => setInlineVariant("dots" as InlineVariant)}
                    >
                      Dots
                    </Button>
                    <Button
                      size="sm"
                      variant={inlineVariant === "pulse" ? "solid" : "outline"}
                      onClick={() => setInlineVariant("pulse" as InlineVariant)}
                    >
                      Pulse
                    </Button>
                    {/* Removed unsupported 'node' variant to satisfy type constraints */}
                  </HStack>
                  <Button
                    colorScheme="green"
                    onClick={() => startDemo("inline", 8000)}
                    isDisabled={activeDemo === "inline"}
                  >
                    {activeDemo === "inline" ? "Running Demo..." : "Try Demo"}
                  </Button>
                </VStack>
              </CardBody>
            </Card>
          </GridItem>
        </Grid>

        <Divider />

        {/* Demo Area */}
        <Box
          position="relative"
          w="full"
          h="300px"
          bg={cardBg}
          borderRadius="lg"
          p={4}
        >
          <Text
            position="absolute"
            top={4}
            left={4}
            fontSize="sm"
            color="gray.500"
          >
            Demo Area
          </Text>

          {/* Show inline progress at the top when active */}
          {activeDemo === "inline" && (
            <Box
              position="absolute"
              top={4}
              left="50%"
              transform="translateX(-50%)"
            >
              <InlineAIProgress
                isProcessing={true}
                message="Processing your request..."
                variant={inlineVariant}
                progress={undefined}
              />
            </Box>
          )}

          {/* Multi-stage and brain progress will show as modals */}
          <AIProgressIndicator
            isProcessing={activeDemo === "pipeline"}
            operationType="research"
            onComplete={() => setActiveDemo(null)}
          />

          {activeDemo === "brain" && (
            <AIBrainProgress
              isProcessing={true}
              progress={65}
              message="AI is generating content..."
              color="purple"
            />
          )}
        </Box>

        {/* Recommendation */}
        <Card bg={cardBg} w="full">
          <CardBody>
            <VStack align="start" spacing={2}>
              <Heading size="sm">💡 Recommendation</Heading>
              <Text fontSize="sm">
                For the ContextAwareToolbar, we recommend the{" "}
                <strong>Compact Node Progress</strong> indicator. It provides
                clear visual feedback with its spinning node and orbiting dots
                without disrupting the user&apos;s workflow and integrates
                seamlessly with the toolbar&apos;s design.
              </Text>
              <Text fontSize="sm" color="gray.600">
                The multi-stage pipeline could be used for longer operations
                like Deep Research, while the AI Brain animation might be
                reserved for special creative tasks.
              </Text>
            </VStack>
          </CardBody>
        </Card>
      </VStack>
    </Box>
  );
};

export default ProgressIndicatorDemo;
