/**
 * AIBrainProgress.tsx
 *
 * An animated AI brain progress indicator with:
 * - Pulsing neural network connections
 * - Glowing effects
 * - Progress percentage
 */

import React, { useState, useEffect } from "react";
import { Box, Text, VStack, useColorModeValue, Fade } from "@chakra-ui/react";
import { keyframes } from "@emotion/react";

interface AIBrainProgressProps {
  isProcessing: boolean;
  progress?: number; // 0-100
  message?: string;
  color?: string;
}

const pulseAnimation = keyframes`
  0%, 100% { opacity: 0.6; transform: scale(1); }
  50% { opacity: 1; transform: scale(1.1); }
`;

const rotateAnimation = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

const orbitAnimation = keyframes`
  from { transform: rotate(0deg) translateX(40px) rotate(0deg); }
  to { transform: rotate(360deg) translateX(40px) rotate(-360deg); }
`;

const dotWaveAnimation = keyframes`
  0%, 100% { 
    opacity: 0;
    transform: scale(0.3);
  }
  25% { 
    opacity: 1;
    transform: scale(1.2);
  }
  50% { 
    opacity: 0.3;
    transform: scale(0.8);
  }
`;

const AIBrainProgress: React.FC<AIBrainProgressProps> = ({
  isProcessing,
  progress = 0,
  message = "AI is thinking...",
  color = "blue",
}) => {
  const [animatedProgress, setAnimatedProgress] = useState(0);
  const [autoProgress, setAutoProgress] = useState(0);

  // Auto-increment progress if not provided
  useEffect(() => {
    if (!isProcessing) {
      setAutoProgress(0);
      return;
    }

    if (progress === 0) {
      // Auto progress mode
      const interval = setInterval(() => {
        setAutoProgress((prev) => {
          const next = prev + Math.random() * 10;
          return next > 95 ? 95 : next;
        });
      }, 500);
      return () => clearInterval(interval);
    }
  }, [isProcessing, progress]);

  // Smooth progress animation
  useEffect(() => {
    const targetProgress = progress > 0 ? progress : autoProgress;
    const timer = setTimeout(() => {
      setAnimatedProgress(targetProgress);
    }, 100);
    return () => clearTimeout(timer);
  }, [progress, autoProgress]);

  const bgColor = useColorModeValue("white", "gray.800");
  const primaryColor = useColorModeValue(`${color}.500`, `${color}.400`);
  const textColor = useColorModeValue("gray.700", "gray.200");

  if (!isProcessing) return null;

  return (
    <Fade in={isProcessing}>
      <Box
        position="fixed"
        top="50%"
        left="50%"
        transform="translate(-50%, -50%)"
        zIndex={9999}
      >
        <VStack spacing={4}>
          {/* Node Container */}
          <Box
            position="relative"
            w="120px"
            h="120px"
            display="flex"
            alignItems="center"
            justifyContent="center"
          >
            {/* Central spinning node */}
            <Box
              position="absolute"
              w="30px"
              h="30px"
              borderRadius="full"
              bg={primaryColor}
              sx={{
                animation: `${rotateAnimation} 4s linear infinite`,
              }}
            >
              {/* Inner details for the node */}
              <Box
                position="absolute"
                top="50%"
                left="50%"
                transform="translate(-50%, -50%)"
                w="10px"
                h="10px"
                borderRadius="full"
                bg={bgColor}
              />
              <Box
                position="absolute"
                top="2px"
                left="50%"
                transform="translateX(-50%)"
                w="4px"
                h="4px"
                borderRadius="full"
                bg={bgColor}
              />
              <Box
                position="absolute"
                bottom="2px"
                left="50%"
                transform="translateX(-50%)"
                w="4px"
                h="4px"
                borderRadius="full"
                bg={bgColor}
              />
            </Box>

            {/* Orbiting dots with wave effect */}
            {[...Array(12)].map((_, i) => {
              const delay = i * 0.1;

              return (
                <Box
                  key={i}
                  position="absolute"
                  left="50%"
                  top="50%"
                  transform="translate(-50%, -50%)"
                  sx={{
                    animation: `${orbitAnimation} 3s linear infinite`,
                    animationDelay: `${delay}s`,
                  }}
                >
                  <Box
                    w="6px"
                    h="6px"
                    borderRadius="full"
                    bg={primaryColor}
                    sx={{
                      animation: `${dotWaveAnimation} 1.2s ease-in-out infinite`,
                      animationDelay: `${delay}s`,
                    }}
                  />
                </Box>
              );
            })}
          </Box>

          {/* Message */}
          <Text
            fontSize="sm"
            color={textColor}
            fontWeight="medium"
            textAlign="center"
            maxW="200px"
          >
            {message}
          </Text>
        </VStack>
      </Box>
    </Fade>
  );
};

export default AIBrainProgress;
