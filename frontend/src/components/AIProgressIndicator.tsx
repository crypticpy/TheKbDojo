/**
 * AIProgressIndicator.tsx
 *
 * A multi-stage progress indicator for AI operations showing:
 * - Current processing stage
 * - Animated progress through stages
 * - Estimated time remaining
 */

import React, { useState, useEffect } from "react";
import {
  Box,
  HStack,
  VStack,
  Text,
  Progress,
  useColorModeValue,
  Fade,
  ScaleFade,
} from "@chakra-ui/react";
import { keyframes } from "@emotion/react";
import { CheckIcon } from "@chakra-ui/icons";
import { FaBrain, FaCogs, FaPencilAlt, FaCheckCircle } from "react-icons/fa";

interface Stage {
  id: string;
  label: string;
  icon: React.ElementType;
  duration: number; // Expected duration in ms
}

interface AIProgressIndicatorProps {
  isProcessing: boolean;
  operationType?: "research" | "transform" | "improve" | "analyze";
  onComplete?: () => void;
  estimatedDuration?: number; // Total estimated duration in ms
}

const pulseAnimation = keyframes`
  0% { transform: scale(1); opacity: 0.8; }
  50% { transform: scale(1.1); opacity: 1; }
  100% { transform: scale(1); opacity: 0.8; }
`;

const flowAnimation = keyframes`
  0% { background-position: 0% 50%; }
  50% { background-position: 100% 50%; }
  100% { background-position: 0% 50%; }
`;

const AIProgressIndicator: React.FC<AIProgressIndicatorProps> = ({
  isProcessing,
  operationType = "transform",
  onComplete,
  estimatedDuration = 15000, // Default 15 seconds
}) => {
  const [currentStage, setCurrentStage] = useState(0);
  const [stageProgress, setStageProgress] = useState(0);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [isComplete, setIsComplete] = useState(false);

  // Define stages based on operation type
  const getStages = (): Stage[] => {
    switch (operationType) {
      case "research":
        return [
          {
            id: "understand",
            label: "Understanding",
            icon: FaBrain,
            duration: 2000,
          },
          { id: "search", label: "Searching", icon: FaCogs, duration: 5000 },
          {
            id: "analyze",
            label: "Analyzing",
            icon: FaPencilAlt,
            duration: 4000,
          },
          {
            id: "synthesize",
            label: "Synthesizing",
            icon: FaCheckCircle,
            duration: 4000,
          },
        ];
      case "improve":
        return [
          { id: "parse", label: "Parsing", icon: FaBrain, duration: 1500 },
          { id: "enhance", label: "Enhancing", icon: FaCogs, duration: 6000 },
          {
            id: "refine",
            label: "Refining",
            icon: FaPencilAlt,
            duration: 4500,
          },
          {
            id: "finalize",
            label: "Finalizing",
            icon: FaCheckCircle,
            duration: 3000,
          },
        ];
      default:
        return [
          { id: "analyze", label: "Analyzing", icon: FaBrain, duration: 3000 },
          { id: "process", label: "Processing", icon: FaCogs, duration: 6000 },
          {
            id: "generate",
            label: "Generating",
            icon: FaPencilAlt,
            duration: 4000,
          },
          {
            id: "complete",
            label: "Completing",
            icon: FaCheckCircle,
            duration: 2000,
          },
        ];
    }
  };

  const stages = getStages();

  // Colors
  const bgColor = useColorModeValue("white", "gray.800");
  const borderColor = useColorModeValue("gray.200", "gray.700");
  const activeColor = useColorModeValue("blue.500", "blue.400");
  const completeColor = useColorModeValue("green.500", "green.400");
  const inactiveColor = useColorModeValue("gray.300", "gray.600");
  const textColor = useColorModeValue("gray.700", "gray.300");

  // Progress tracking
  useEffect(() => {
    if (!isProcessing) {
      setCurrentStage(0);
      setStageProgress(0);
      setElapsedTime(0);
      setIsComplete(false);
      return;
    }

    const startTime = Date.now();
    const interval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      setElapsedTime(elapsed);

      // Calculate which stage we should be in
      let totalDuration = 0;
      let foundStage = false;

      for (let i = 0; i < stages.length; i++) {
        totalDuration += stages[i].duration;
        if (elapsed < totalDuration && !foundStage) {
          setCurrentStage(i);
          const stageStart = totalDuration - stages[i].duration;
          const stageElapsed = elapsed - stageStart;
          setStageProgress((stageElapsed / stages[i].duration) * 100);
          foundStage = true;
        }
      }

      // If we've completed all stages
      if (elapsed >= totalDuration) {
        setIsComplete(true);
        clearInterval(interval);
        setTimeout(() => {
          onComplete?.();
        }, 1000);
      }
    }, 100);

    return () => clearInterval(interval);
  }, [isProcessing, stages, onComplete]);

  if (!isProcessing && !isComplete) return null;

  const formatTime = (ms: number) => {
    const seconds = Math.floor(ms / 1000);
    return `${seconds}s`;
  };

  const estimatedRemaining = Math.max(0, estimatedDuration - elapsedTime);

  return (
    <ScaleFade in={isProcessing || isComplete} initialScale={0.9}>
      <Box
        position="fixed"
        top="50%"
        left="50%"
        transform="translate(-50%, -50%)"
        bg={bgColor}
        border="1px solid"
        borderColor={borderColor}
        borderRadius="xl"
        p={6}
        boxShadow="xl"
        minW="400px"
        zIndex={9999}
      >
        <VStack spacing={4}>
          {/* Header */}
          <Text fontSize="lg" fontWeight="semibold" color={textColor}>
            {isComplete
              ? "Complete!"
              : `AI ${operationType === "research" ? "Research" : "Processing"}...`}
          </Text>

          {/* Stage Indicators */}
          <HStack spacing={3} w="full" justify="center">
            {stages.map((stage, index) => {
              const isActive = index === currentStage;
              const isPassed = index < currentStage || isComplete;
              const Icon = stage.icon;

              return (
                <VStack key={stage.id} spacing={1}>
                  <Box
                    position="relative"
                    w="50px"
                    h="50px"
                    borderRadius="full"
                    bg={
                      isPassed
                        ? completeColor
                        : isActive
                          ? activeColor
                          : inactiveColor
                    }
                    display="flex"
                    alignItems="center"
                    justifyContent="center"
                    transition="all 0.3s"
                    sx={
                      isActive
                        ? {
                            animation: `${pulseAnimation} 1.5s ease-in-out infinite`,
                          }
                        : undefined
                    }
                  >
                    {isPassed && index < stages.length - 1 ? (
                      <CheckIcon color="white" boxSize={5} />
                    ) : (
                      <Icon
                        color="white"
                        size={20}
                        style={{
                          transform: isActive ? "scale(1.1)" : "scale(1)",
                          transition: "transform 0.3s",
                        }}
                      />
                    )}

                    {/* Progress ring for active stage */}
                    {isActive && (
                      <Box
                        position="absolute"
                        inset="-3px"
                        borderRadius="full"
                        border="3px solid"
                        borderColor={activeColor}
                        opacity={0.3}
                      />
                    )}
                  </Box>

                  <Text
                    fontSize="xs"
                    fontWeight={isActive ? "bold" : "normal"}
                    color={isActive ? activeColor : textColor}
                    textAlign="center"
                  >
                    {stage.label}
                  </Text>
                </VStack>
              );
            })}
          </HStack>

          {/* Progress Bar */}
          {!isComplete && (
            <Box w="full">
              <Progress
                value={(elapsedTime / estimatedDuration) * 100}
                size="sm"
                colorScheme="blue"
                borderRadius="full"
                bg={useColorModeValue("gray.100", "gray.700")}
                sx={{
                  "& > div": {
                    background: `linear-gradient(90deg, ${activeColor} 0%, ${completeColor} 100%)`,
                    backgroundSize: "200% 200%",
                    animation: `${flowAnimation} 3s ease infinite`,
                  },
                }}
              />
            </Box>
          )}

          {/* Time Estimate */}
          {!isComplete && (
            <HStack spacing={4} fontSize="sm" color={textColor}>
              <Text>Elapsed: {formatTime(elapsedTime)}</Text>
              <Text>•</Text>
              <Text>Remaining: ~{formatTime(estimatedRemaining)}</Text>
            </HStack>
          )}

          {/* Completion Message */}
          {isComplete && (
            <Fade in={isComplete}>
              <Text fontSize="sm" color={completeColor} fontWeight="medium">
                AI processing completed successfully!
              </Text>
            </Fade>
          )}
        </VStack>
      </Box>
    </ScaleFade>
  );
};

export default AIProgressIndicator;
