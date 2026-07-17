import { UseToastOptions } from "@chakra-ui/react";

/**
 * Standardized error types for the application
 */
export enum ErrorType {
  CONNECTION = "CONNECTION",
  TIMEOUT = "TIMEOUT",
  PAYLOAD_TOO_LARGE = "PAYLOAD_TOO_LARGE",
  VALIDATION = "VALIDATION",
  SERVER = "SERVER",
  UNAUTHORIZED = "UNAUTHORIZED",
  FORBIDDEN = "FORBIDDEN",
  NOTFOUND = "NOTFOUND",
  UNKNOWN = "UNKNOWN",
}

/**
 * Standard error response structure
 */
export interface ErrorResponse {
  type: ErrorType;
  message: string;
  title: string;
  description: string;
  originalError?: Error;
}

/**
 * Determines the type of error based on the error message
 * @param error The error object or message
 * @returns The error type
 */
export const determineErrorType = (error: Error | string): ErrorType => {
  const message = typeof error === "string" ? error : error.message || "";

  // Check for connection issues
  if (
    message.includes("Failed to fetch") ||
    message.includes("NetworkError") ||
    message.includes("Cannot connect to the API") ||
    message.includes("network") ||
    message.includes("ERR_CONNECTION") ||
    message.includes("socket closed") ||
    message.includes("WebSocket is not open") ||
    message.includes("connection") ||
    message.includes("ECONNREFUSED")
  ) {
    return ErrorType.CONNECTION;
  }

  // Check for timeout errors
  if (
    message.includes("timed out") ||
    message.includes("timeout") ||
    message.includes("Timeout") ||
    message.includes("ETIMEOUT")
  ) {
    return ErrorType.TIMEOUT;
  }

  // Check for 413 payload-too-large errors
  if (
    message.includes("413") ||
    message.includes("too large") ||
    message.includes("Too Large")
  ) {
    return ErrorType.PAYLOAD_TOO_LARGE;
  }

  // Check for validation errors
  if (
    message.includes("required") ||
    message.includes("validation") ||
    message.includes("invalid") ||
    message.includes("Invalid") ||
    message.includes("required field") ||
    message.includes("required parameter") ||
    message.includes("must be")
  ) {
    return ErrorType.VALIDATION;
  }

  // Check for 401 unauthorized errors
  if (
    message.includes("401") ||
    message.includes("unauthorized") ||
    message.includes("Unauthorized") ||
    message.includes("unauthenticated") ||
    message.includes("authentication")
  ) {
    return ErrorType.UNAUTHORIZED;
  }

  // Check for 403 forbidden errors
  if (
    message.includes("403") ||
    message.includes("forbidden") ||
    message.includes("Forbidden") ||
    message.includes("not allowed") ||
    message.includes("permission") ||
    message.includes("access denied")
  ) {
    return ErrorType.FORBIDDEN;
  }

  // Check for 404 not found errors
  if (
    message.includes("404") ||
    message.includes("not found") ||
    message.includes("Not Found") ||
    message.includes("does not exist")
  ) {
    return ErrorType.NOTFOUND;
  }

  // Check for server errors (5xx)
  if (
    message.includes("HTTP error") ||
    message.includes("status:") ||
    message.includes("server") ||
    message.includes("500") ||
    message.includes("Internal Server Error") ||
    message.includes("server error")
  ) {
    return ErrorType.SERVER;
  }

  return ErrorType.UNKNOWN;
};

/**
 * Process an error into a standardized error response
 * @param error The error object or message
 * @returns A standardized error response
 */
export const processError = (error: Error | string): ErrorResponse => {
  const message =
    typeof error === "string"
      ? error
      : error.message || "An unexpected error occurred";
  const errorType = determineErrorType(error);

  let title = "Error";
  let description = message;

  switch (errorType) {
    case ErrorType.CONNECTION:
      title = "Connection Error";
      description =
        "Cannot connect to the backend service. Make sure the server is running and your internet connection is active.";
      break;

    case ErrorType.TIMEOUT:
      title = "Request Timeout";
      description =
        "The request took too long to complete. The server might be under heavy load. Please try again later.";
      break;

    case ErrorType.PAYLOAD_TOO_LARGE:
      title = "Content Too Large";
      description =
        "The content you sent is larger than the server accepts. Try a smaller selection, a shorter log excerpt, or a smaller image.";
      break;

    case ErrorType.VALIDATION:
      title = "Validation Error";
      description = message;
      break;

    case ErrorType.SERVER:
      title = "Server Error";
      description =
        "The server encountered an error processing your request. Our team has been notified.";
      break;

    case ErrorType.UNAUTHORIZED:
      title = "Authentication Error";
      description = "You are not authenticated. Please log in and try again.";
      break;

    case ErrorType.FORBIDDEN:
      title = "Access Denied";
      description = "You don't have permission to perform this action.";
      break;

    case ErrorType.NOTFOUND:
      title = "Not Found";
      description = "The requested resource was not found.";
      break;

    case ErrorType.UNKNOWN:
    default:
      title = "Unexpected Error";
      description =
        message || "An unexpected error occurred. Please try again.";
      break;
  }

  return {
    type: errorType,
    message,
    title,
    description,
    originalError: typeof error === "string" ? new Error(error) : error,
  };
};

/**
 * Creates a toast configuration object from an error response
 * @param error The error response or raw error
 * @returns Toast configuration object
 */
export const createErrorToast = (
  error: ErrorResponse | Error | string,
): UseToastOptions => {
  const errorResponse =
    typeof error === "object" && "type" in error ? error : processError(error);

  return {
    title: errorResponse.title,
    description: errorResponse.description,
    status: "error",
    duration: 5000,
    isClosable: true,
  };
};

/**
 * Creates a special toast for backend connection errors with longer duration
 * @returns Toast configuration object
 */
export const createBackendConnectionErrorToast = (): UseToastOptions => {
  return {
    title: "Backend Connection Error",
    description:
      "Cannot connect to the AI backend service. Make sure the backend server is running on port 8000.",
    status: "error",
    duration: 10000,
    isClosable: true,
  };
};

/**
 * Handles fetch response errors consistently
 * @param response The fetch Response object
 * @returns The parsed JSON if the response is OK
 * @throws Error with appropriate message if response is not OK
 */
export const handleFetchResponse = async (response: Response): Promise<any> => {
  if (!response.ok) {
    let errorMessage;

    try {
      // Try to get a structured error message from the response
      const errorData = await response.json();
      errorMessage =
        errorData.message ||
        errorData.error ||
        errorData.detail ||
        `HTTP error ${response.status}`;
    } catch (e) {
      // If parsing fails, use a generic message based on status
      errorMessage = getHttpStatusErrorMessage(response.status);
    }

    const error = new Error(errorMessage);
    throw error;
  }

  return response.json();
};

/**
 * Returns a user-friendly error message for HTTP status codes
 * @param status HTTP status code
 * @returns User-friendly error message
 */
export const getHttpStatusErrorMessage = (status: number): string => {
  switch (status) {
    case 400:
      return "Bad request: The server could not understand the request.";
    case 401:
      return "Unauthorized: You need to be authenticated to perform this action.";
    case 403:
      return "Forbidden: You don't have permission to access this resource.";
    case 404:
      return "Not Found: The requested resource could not be found.";
    case 408:
      return "Request Timeout: The server timed out waiting for the request.";
    case 413:
      return "Content Too Large: The content you sent exceeds the server's size limit.";
    case 429:
      return "Too Many Requests: You have sent too many requests in a given amount of time.";
    case 500:
      return "Internal Server Error: The server encountered an unexpected condition.";
    case 502:
      return "Bad Gateway: The server received an invalid response from the upstream server.";
    case 503:
      return "Service Unavailable: The server is currently unavailable.";
    case 504:
      return "Gateway Timeout: The upstream server failed to send a request in time.";
    default:
      return `HTTP error ${status}`;
  }
};
