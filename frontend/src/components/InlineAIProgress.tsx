/**
 * InlineAIProgress.tsx
 *
 * A sleek inline progress indicator that appears within the toolbar:
 * - Smooth wave animation
 * - Contextual messages
 * - Non-intrusive design
 */

import React, { useState, useEffect } from "react";
import {
  Box,
  HStack,
  Text,
  useColorModeValue,
  Fade,
  Progress,
} from "@chakra-ui/react";
import { keyframes } from "@emotion/react";
import { motion, AnimatePresence } from "framer-motion";

interface InlineAIProgressProps {
  isProcessing: boolean;
  message?: string;
  progress?: number;
  variant?: "wave" | "dots" | "pulse";
}

const waveAnimation = keyframes`
  0%, 100% {
    transform: translateX(-100%);
  }
  50% {
    transform: translateX(100%);
  }
`;

const dotAnimation = keyframes`
  0%, 20% {
    transform: scale(0);
    opacity: 0;
  }
  40% {
    transform: scale(1);
    opacity: 1;
  }
  60%, 100% {
    transform: scale(0);
    opacity: 0;
  }
`;

const pulseAnimation = keyframes`
  0%, 100% {
    opacity: 0.4;
  }
  50% {
    opacity: 1;
  }
`;

const InlineAIProgress: React.FC<InlineAIProgressProps> = ({
  isProcessing,
  message = "AI processing...",
  progress,
  variant = "wave",
}) => {
  const [currentMessage, setCurrentMessage] = useState(message);
  const [messageIndex, setMessageIndex] = useState(0);

  // Rotating messages for long operations
  const messages = React.useMemo(
    () => [
      "AI is analyzing...",
      "Processing your request...",
      "Almost there...",
      "Finalizing results...",
    ],
    [],
  );

  useEffect(() => {
    if (!isProcessing) {
      setMessageIndex(0);
      return;
    }

    const interval = setInterval(() => {
      setMessageIndex((prev) => (prev + 1) % messages.length);
    }, 3000);

    return () => clearInterval(interval);
  }, [isProcessing, messages.length]);

  useEffect(() => {
    setCurrentMessage(message || messages[messageIndex]);
  }, [message, messageIndex, messages]);

  const bgColor = useColorModeValue("gray.50", "gray.800");
  const borderColor = useColorModeValue("gray.200", "gray.700");
  const primaryColor = useColorModeValue("blue.500", "blue.400");
  const textColor = useColorModeValue("gray.600", "gray.400");

  if (!isProcessing) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10 }}
        transition={{ duration: 0.2 }}
      >
        <Box
          bg={bgColor}
          border="1px solid"
          borderColor={borderColor}
          borderRadius="full"
          px={4}
          py={2}
          overflow="hidden"
          position="relative"
        >
          <HStack spacing={3}>
            {/* Animated Indicator */}
            {variant === "wave" && (
              <Box position="relative" w="60px" h="20px" overflow="hidden">
                <Box
                  position="absolute"
                  top="50%"
                  left="0"
                  w="30px"
                  h="2px"
                  bg={primaryColor}
                  transform="translateY(-50%)"
                  sx={{
                    animation: `${waveAnimation} 1.5s ease-in-out infinite`,
                  }}
                  borderRadius="full"
                />
              </Box>
            )}

            {variant === "dots" && (
              <HStack spacing={1}>
                {[0, 1, 2].map((i) => (
                  <Box
                    key={i}
                    w="6px"
                    h="6px"
                    borderRadius="full"
                    bg={primaryColor}
                    sx={{
                      animation: `${dotAnimation} 1.4s ease-in-out infinite`,
                      animationDelay: `${i * 0.2}s`,
                    }}
                  />
                ))}
              </HStack>
            )}

            {variant === "pulse" && (
              <Box
                w="40px"
                h="4px"
                bg={primaryColor}
                borderRadius="full"
                sx={{
                  animation: `${pulseAnimation} 1s ease-in-out infinite`,
                }}
              />
            )}

            {/* Message */}
            <Text fontSize="sm" color={textColor} fontWeight="medium">
              {currentMessage}
            </Text>

            {/* Progress indicator if available */}
            {progress !== undefined && (
              <Box w="60px">
                <Progress
                  value={progress}
                  size="xs"
                  colorScheme="blue"
                  borderRadius="full"
                  bg={useColorModeValue("gray.200", "gray.700")}
                />
              </Box>
            )}
          </HStack>
        </Box>
      </motion.div>
    </AnimatePresence>
  );
};

export default InlineAIProgress;
