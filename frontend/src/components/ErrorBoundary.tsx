import React, { Component, ReactNode } from "react";
import {
  Box,
  Button,
  Heading,
  Text,
  VStack,
  useColorModeValue,
  Alert,
  AlertIcon,
  AlertTitle,
  AlertDescription,
} from "@chakra-ui/react";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    // Update state so the next render will show the fallback UI.
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    // Log error to error reporting service
    if (process.env.NODE_ENV !== "production") {
      console.error("ErrorBoundary caught an error:", error, errorInfo);
    }
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return <>{this.props.fallback}</>;
      }

      return (
        <ErrorBoundaryFallback
          error={this.state.error}
          resetError={this.handleReset}
        />
      );
    }

    return this.props.children;
  }
}

// Fallback component with Chakra UI styling
function ErrorBoundaryFallback({
  error,
  resetError,
}: {
  error: Error | null;
  resetError: () => void;
}) {
  const bgColor = useColorModeValue("white", "gray.800");
  const borderColor = useColorModeValue("gray.200", "gray.700");

  return (
    <Box
      p={6}
      maxW="600px"
      mx="auto"
      mt={8}
      bg={bgColor}
      borderRadius="lg"
      borderWidth="1px"
      borderColor={borderColor}
      boxShadow="lg"
    >
      <Alert status="error" mb={4} borderRadius="md">
        <AlertIcon />
        <Box>
          <AlertTitle>Something went wrong!</AlertTitle>
          <AlertDescription>
            The application encountered an unexpected error.
          </AlertDescription>
        </Box>
      </Alert>

      <VStack spacing={4} align="stretch">
        <Heading size="md" color="red.600">
          Error Details
        </Heading>
        <Text
          fontSize="sm"
          fontFamily="mono"
          p={3}
          bg="red.50"
          borderRadius="md"
          color="red.800"
        >
          {error?.message || "Unknown error occurred"}
        </Text>

        {process.env.NODE_ENV === "development" && error?.stack && (
          <Box>
            <Text fontSize="sm" fontWeight="bold" mb={2}>
              Stack Trace:
            </Text>
            <Text
              fontSize="xs"
              fontFamily="mono"
              p={3}
              bg="gray.100"
              borderRadius="md"
              overflowX="auto"
              whiteSpace="pre-wrap"
            >
              {error.stack}
            </Text>
          </Box>
        )}

        <Button colorScheme="blue" onClick={resetError} size="md" width="full">
          Try Again
        </Button>
      </VStack>
    </Box>
  );
}

export default ErrorBoundary;
