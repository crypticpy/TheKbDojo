/**
 * CompactNodeProgress.tsx
 *
 * A compact spinning node with orbiting dots for inline toolbar use
 */

import React from "react";
import { Box, HStack, Text, useColorModeValue } from "@chakra-ui/react";
import { keyframes } from "@emotion/react";

interface CompactNodeProgressProps {
  message?: string;
  hideMessage?: boolean;
}

const spin = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

const orbit = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

const pulse = keyframes`
  0% { 
    opacity: 0;
    transform: scale(0.2);
  }
  20% { 
    opacity: 0.4;
    transform: scale(0.6);
  }
  40% { 
    opacity: 1;
    transform: scale(1.2);
  }
  60% { 
    opacity: 0.6;
    transform: scale(0.8);
  }
  80% { 
    opacity: 0.2;
    transform: scale(0.4);
  }
  100% { 
    opacity: 0;
    transform: scale(0.2);
  }
`;

const CompactNodeProgress: React.FC<CompactNodeProgressProps> = ({
  message = "Processing...",
  hideMessage = false,
}) => {
  const primaryColor = useColorModeValue("blue.500", "blue.400");
  const textColor = useColorModeValue("gray.600", "gray.400");
  const bgColor = useColorModeValue("white", "gray.800");

  return (
    <HStack spacing={3}>
      {/* Spinning node container - increased size for better centering */}
      <Box position="relative" w="40px" h="40px">
        {/* Orbiting dots container - this rotates */}
        <Box
          position="absolute"
          inset="0"
          sx={{
            animation: `${orbit} 3s linear infinite`,
          }}
        >
          {/* Orbiting dots - positioned in a circle */}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
            const angle = (i * 45 * Math.PI) / 180; // 360/8 = 45 degrees per dot
            const radius = 15; // Distance from center
            const x = Math.cos(angle) * radius + 20; // 20 is half of 40px container
            const y = Math.sin(angle) * radius + 20;

            return (
              <Box
                key={i}
                position="absolute"
                left={`${x}px`}
                top={`${y}px`}
                transform="translate(-50%, -50%)"
                w="3px"
                h="3px"
                borderRadius="full"
                bg={primaryColor}
                sx={{
                  animation: `${pulse} 2.4s ease-in-out infinite`,
                  animationDelay: `${i * 0.3}s`, // Staggered for wave effect
                }}
              />
            );
          })}
        </Box>

        {/* Central node - perfectly centered */}
        <Box
          position="absolute"
          left="50%"
          top="50%"
          transform="translate(-50%, -50%)"
          w="12px"
          h="12px"
          borderRadius="full"
          bg={primaryColor}
          zIndex={2}
          sx={{
            animation: `${spin} 3s linear infinite`,
          }}
        >
          <Box
            position="absolute"
            top="50%"
            left="50%"
            transform="translate(-50%, -50%)"
            w="4px"
            h="4px"
            borderRadius="full"
            bg={bgColor}
          />
        </Box>
      </Box>

      {/* Message */}
      {!hideMessage && (
        <Text fontSize="sm" color={textColor} fontWeight="medium">
          {message}
        </Text>
      )}
    </HStack>
  );
};

export default CompactNodeProgress;
