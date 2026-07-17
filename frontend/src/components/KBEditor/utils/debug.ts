/**
 * Utility for conditional debug logging
 * Only logs in development environment to avoid leaking logs to production
 */

const isDev = process.env.NODE_ENV !== "production";

/**
 * Logs debug information only in development mode
 * @param message - The message to log
 * @param data - Optional data to include in the log
 */
export const debugLog = (message: string, data?: any): void => {
  if (isDev) {
    if (data !== undefined) {
      console.log(`[DEBUG] ${message}:`, data);
    } else {
      console.log(`[DEBUG] ${message}`);
    }
  }
};

/**
 * Logs error information (always logged)
 * @param message - The error message to log
 * @param error - Optional error object to include in the log
 */
export const errorLog = (message: string, error?: any): void => {
  if (process.env.NODE_ENV !== "production") {
    if (error !== undefined) {
      console.error(`[ERROR] ${message}:`, error);
    } else {
      console.error(`[ERROR] ${message}`);
    }
  }
};
