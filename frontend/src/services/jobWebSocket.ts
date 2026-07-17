import { errorLog, debugLog } from "../components/KBEditor/utils/debug";

export interface JobWebSocketCallbacks {
  onOpen?: () => void;
  onMessage?: (data: any) => void;
  onStatus?: (data: {
    status: string;
    progress: string;
    result?: any;
    error?: string;
  }) => void;
  onResult?: (result: any) => void;
  onQueryUpdate?: (update: any) => void;
  onError?: (error: string) => void;
  onClose?: () => void;
  onFallback?: () => void;
}

export interface JobWebSocketConnection {
  disconnect: () => void;
  sendMessage: (data: any) => boolean;
  isActive: () => boolean;
}

const DEFAULT_TIMEOUT_MS = 120000; // 2 minutes to match server timeout + buffer
const DEFAULT_RECONNECTS = 5;

/**
 * Check if WebSockets are supported by the browser
 * @returns Boolean indicating whether WebSockets are supported
 */
const isWebSocketSupported = (): boolean => {
  return typeof WebSocket !== "undefined";
};

export const connectToJob = (
  jobId: string,
  jobType: string, // Allow any job type string
  callbacks: JobWebSocketCallbacks = {},
  options?: { timeoutMs?: number; reconnectAttempts?: number },
): JobWebSocketConnection => {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxReconnects = options?.reconnectAttempts ?? DEFAULT_RECONNECTS;

  // Check for WebSocket support immediately
  if (!isWebSocketSupported()) {
    debugLog("WebSockets not supported in this browser");
    // Use setTimeout to ensure consistent async behavior
    setTimeout(() => {
      callbacks.onFallback?.();
    }, 0);
    // Return no-op implementation of the interface
    return {
      disconnect: () => {},
      sendMessage: () => false,
      isActive: () => false,
    };
  }

  // Create the WebSocket URL
  const protocol =
    typeof window !== "undefined" && window.location.protocol === "https:"
      ? "wss"
      : "ws";
  const backendOrigin =
    (typeof process !== "undefined" &&
      process.env.NEXT_PUBLIC_BACKEND_ORIGIN) ||
    "http://127.0.0.1:8000";
  const backendHost = (() => {
    try {
      const u = new URL(backendOrigin);
      return u.host;
    } catch {
      return "127.0.0.1:8000";
    }
  })();

  // Handle different job types
  let path = "/api/ai/ws/research/"; // Default path for research jobs with API prefix
  if (jobType === "rootcause") {
    path = "/api/ai/rootcause/ws/rootcause/";
  } else if (jobType === "kbit") {
    path = "/api/ai/ws/kbit/";
  } else if (jobType === "review" || jobType === "document-review") {
    path = "/api/ai/ws/review/";
  } else if (
    jobType === "research" ||
    jobType === "deep-research" ||
    jobType === "standard-research"
  ) {
    // All research types use the same WebSocket path
    path = "/api/ai/ws/research/";
  } else if (jobType === "improve" || jobType === "dual-improve") {
    // Improve jobs also use the research WebSocket path since they share the same backend structure
    path = "/api/ai/ws/research/";
  }
  // Construct final URL
  const url = `${protocol}://${backendHost}${path}${jobId}`;

  debugLog(`Creating WebSocket connection to ${url}`, { jobId, jobType });

  // State variables
  let ws: WebSocket | null = null;
  let closed = false;
  let userClosed = false; // distinguishes disconnect() from an offline pause
  let reconnects = 0;
  let inactivityTimer: ReturnType<typeof setTimeout> | null = null;
  let pingTimer: ReturnType<typeof setTimeout> | null = null;
  let pingFailures = 0; // Track consecutive ping failures
  const MAX_PING_FAILURES = 3; // Number of failures before assuming connection is dead
  let pendingMessages: any[] = []; // Queue messages if sending before connection is ready

  // Track inactivity - if no message received within timeoutMs, fallback
  const startInactivityTimer = () => {
    if (inactivityTimer) {
      clearTimeout(inactivityTimer);
    }
    inactivityTimer = setTimeout(() => {
      debugLog(`Inactivity timeout after ${timeoutMs}ms for job ${jobId}`);
      callbacks.onFallback?.();
      disconnect();
    }, timeoutMs);
  };

  // Send a ping every 30 seconds to keep connection alive
  const startPingTimer = () => {
    if (pingTimer) {
      clearTimeout(pingTimer);
    }
    pingTimer = setTimeout(() => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          debugLog(`Sending ping to job ${jobId}`);
          ws.send(JSON.stringify({ type: "ping" }));
          pingFailures = 0; // Reset on successful send
          startPingTimer(); // Schedule next ping
        } catch (err) {
          // If we can't send a ping, track failure
          pingFailures++;
          errorLog(
            `Error sending ping (failure ${pingFailures}/${MAX_PING_FAILURES})`,
            err,
          );

          if (pingFailures >= MAX_PING_FAILURES) {
            debugLog(
              `Too many ping failures (${pingFailures}), closing connection`,
            );
            if (ws) {
              ws.close();
            }
          } else {
            // Retry ping after a short delay
            setTimeout(startPingTimer, 5000);
          }
        }
      } else if (ws) {
        // WebSocket exists but isn't open - possibly schedule a reconnect
        debugLog(
          `Ping scheduled but WebSocket not open (state: ${ws.readyState})`,
        );
        setTimeout(startPingTimer, 5000);
      }
    }, 30000); // 30 second ping interval
  };

  // Handle incoming WebSocket messages
  const handleMessage = (event: MessageEvent) => {
    // Reset inactivity timer on any message
    startInactivityTimer();

    try {
      const data = JSON.parse(event.data);

      // Check for "job not found" error and treat as permanent failure
      if (data.error && data.error.includes("not found")) {
        debugLog(
          `Job ${jobId} not found on server, stopping reconnection attempts`,
        );
        closed = true; // Prevent reconnection
        callbacks.onError?.(data.error);
        disconnect();
        return;
      }

      // Provide raw message data through the onMessage callback
      callbacks.onMessage?.(data);

      // Handle ping/pong messages
      if (data.type === "ping") {
        debugLog("Received ping from server, sending pong");
        // Respond to server ping with pong
        sendMessage({ type: "pong", timestamp: Date.now() });
        return;
      }

      if (data.type === "pong") {
        debugLog("Received pong response");
        pingFailures = 0; // Reset ping failure counter
        return;
      }

      // Process status updates
      if (data.status !== undefined) {
        callbacks.onStatus?.({
          status: data.status,
          progress: data.progress || "",
          result: data.result,
          error: data.error,
        });
      }

      // Handle specific data types with their own callbacks
      if (data.result !== undefined) {
        callbacks.onResult?.(data.result);
      }

      if (data.query_update !== undefined) {
        callbacks.onQueryUpdate?.(data.query_update);
      }
    } catch (err) {
      errorLog("Failed to parse WebSocket message", err);
    }
  };

  // Send a message to the WebSocket, queueing if not ready
  const sendMessage = (data: any) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      // Queue message to be sent when connection is established
      pendingMessages.push(data);
      debugLog(`WebSocket not ready, queuing message`, {
        jobId,
        dataType: typeof data,
      });
      return false;
    }

    try {
      const message = typeof data === "string" ? data : JSON.stringify(data);
      ws.send(message);
      return true;
    } catch (err) {
      errorLog("Error sending WebSocket message", err);
      return false;
    }
  };

  // Process any queued messages
  const processPendingMessages = () => {
    if (pendingMessages.length > 0 && ws && ws.readyState === WebSocket.OPEN) {
      debugLog(`Processing ${pendingMessages.length} pending messages`, {
        jobId,
      });

      // Create a copy and clear original to avoid race conditions
      const messages = [...pendingMessages];
      pendingMessages = [];

      // Send all pending messages
      messages.forEach((msg) => {
        try {
          const message = typeof msg === "string" ? msg : JSON.stringify(msg);
          ws?.send(message);
        } catch (err) {
          errorLog("Error sending queued message", err);
        }
      });
    }
  };

  // Connect to the WebSocket
  const connect = () => {
    if (closed) {
      debugLog("Connection already closed, not reconnecting", { jobId });
      return;
    }

    debugLog(
      `Connecting to WebSocket for job ${jobId} (attempt ${reconnects + 1}/${maxReconnects + 1})`,
    );

    try {
      // Create new WebSocket connection
      ws = new WebSocket(url);

      // Handle connection established
      ws.onopen = () => {
        debugLog(`WebSocket connection established for job ${jobId}`);
        reconnects = 0;

        // Start timers
        startInactivityTimer();
        startPingTimer();

        // Process any messages queued while connection was being established
        processPendingMessages();

        // Notify callback
        callbacks.onOpen?.();
      };

      // Handle incoming messages
      ws.onmessage = handleMessage;

      // Handle connection errors
      ws.onerror = (ev) => {
        const errorMessage = `WebSocket error for job ${jobId}`;
        errorLog(errorMessage, ev);
        callbacks.onError?.(errorMessage);
      };

      // Handle connection closed
      ws.onclose = (event) => {
        debugLog(`WebSocket closed for job ${jobId}`, {
          code: event.code,
          reason: event.reason,
          wasClean: event.wasClean,
        });

        // Clear all timers
        if (inactivityTimer) {
          clearTimeout(inactivityTimer);
        }
        if (pingTimer) {
          clearTimeout(pingTimer);
        }

        // If explicitly closed by user, don't reconnect
        if (closed) {
          callbacks.onClose?.();
          return;
        }

        // Attempt to reconnect if below max attempts
        if (reconnects < maxReconnects) {
          reconnects += 1;
          const delay = Math.min(1000 * reconnects, 10000); // Exponential backoff, max 10s
          debugLog(
            `Reconnecting in ${delay}ms (attempt ${reconnects}/${maxReconnects})`,
          );
          setTimeout(connect, delay);
        } else {
          // Max reconnects reached, fall back
          debugLog(
            `Max reconnection attempts (${maxReconnects}) reached, falling back`,
          );
          callbacks.onFallback?.();
        }
      };
    } catch (err) {
      // Handle WebSocket initialization errors (might occur in some browsers)
      errorLog("WebSocket connection error", err);
      callbacks.onError?.(
        err instanceof Error ? err.message : "WebSocket connection error",
      );
      callbacks.onFallback?.();
    }
  };

  // Tear down the socket and timers without touching the network listeners
  // (shared by disconnect() and the offline pause, which must stay
  // resumable).
  const closeSocket = () => {
    // Clear all timers
    if (inactivityTimer) {
      clearTimeout(inactivityTimer);
      inactivityTimer = null;
    }

    if (pingTimer) {
      clearTimeout(pingTimer);
      pingTimer = null;
    }

    // Clear pending messages
    pendingMessages = [];

    // Close the WebSocket if it exists
    if (ws) {
      // Only attempt to close if the connection is open or connecting
      if (
        ws.readyState === WebSocket.OPEN ||
        ws.readyState === WebSocket.CONNECTING
      ) {
        try {
          ws.close(1000, "Client disconnected");
        } catch (err) {
          // Ignore errors when closing the WebSocket (can happen in some browsers)
          errorLog("Error closing WebSocket", err);
        }
      }

      // Clean up references to avoid memory leaks
      ws.onopen = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      ws = null;
    }
  };

  // Disconnect from the WebSocket (user/manager-initiated: final)
  const disconnect = () => {
    debugLog(`Disconnecting WebSocket for job ${jobId}`);
    closed = true;
    userClosed = true;
    removeNetworkListeners();
    closeSocket();
  };

  // Check if connection is active (OPEN state)
  const isActive = (): boolean => {
    return !closed && ws !== null && ws.readyState === WebSocket.OPEN;
  };

  // Listen to offline/online events to pause/resume connections. Named
  // handlers so disconnect() can remove them — anonymous listeners leaked
  // once per connection and kept reconnecting closed jobs.
  const handleOffline = () => {
    debugLog("Browser offline, closing WebSocket and pausing reconnects");
    closed = true;
    closeSocket();
  };
  const handleOnline = () => {
    if (userClosed) {
      debugLog("Browser online, but connection was closed; not reconnecting");
      return;
    }
    debugLog("Browser online, attempting to reconnect");
    closed = false;
    reconnects = 0;
    connect();
  };
  const removeNetworkListeners = () => {
    if (typeof window !== "undefined") {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
  }

  // Start the connection process
  connect();

  // Return the public interface of the WebSocket connection
  return {
    disconnect,
    sendMessage,
    isActive,
  };
};

export default connectToJob;
