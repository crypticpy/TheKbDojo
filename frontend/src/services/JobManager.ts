import {
  connectToJob,
  JobWebSocketCallbacks,
  JobWebSocketConnection,
} from "./jobWebSocket";
import { debugLog, errorLog } from "../components/KBEditor/utils/debug";
import { fetchResearchJobStatus } from "../components/KBEditor/utils/api";

const TERMINAL_STATUSES = new Set([
  "completed",
  "failed",
  "error",
  "cancelled",
  "interrupted",
]);

const INTERRUPTED_MESSAGE =
  "The server restarted while this job was running — please rerun it.";

const MAX_POLL_FAILURES = 5;
const POLL_INTERVAL_MS = 5000;

export interface ManagedJob {
  jobId: string;
  jobType: string;
  status: string;
  progress: string | number;
  result?: any;
  error?: string;
  createdAt: number;
  updatedAt: number;
  connection?: JobWebSocketConnection;
  subscribers: Set<(job: ManagedJob) => void>;
  query?: string; // Added for research job types to store the query
  /** Interval handle for the REST polling fallback, when active. */
  pollTimer?: ReturnType<typeof setInterval>;
  /** Consecutive poll failures while falling back to REST polling. */
  pollFailures?: number;
}

/**
 * Normalize a backend-supplied error into a display string.
 * Backend error payloads may be a string, an AgentContent-shaped object
 * ({content, format}), or an arbitrary object.
 */
function normalizeErrorValue(error: unknown): string {
  if (typeof error === "string") {
    return error;
  }
  if (error && typeof error === "object") {
    const maybeContent = (error as { content?: unknown }).content;
    if (typeof maybeContent === "string") {
      return maybeContent;
    }
    try {
      const json = JSON.stringify(error);
      return json.length > 500 ? `${json.slice(0, 500)}...` : json;
    } catch {
      return String(error);
    }
  }
  return String(error);
}

class JobManager {
  private jobs: Map<string, ManagedJob> = new Map();
  private globalSubscribers: Set<(jobs: Map<string, ManagedJob>) => void> =
    new Set();

  public initiateJob(
    jobId: string,
    jobType: string,
    initialData?: Partial<ManagedJob>,
  ) {
    const now = Date.now();
    const newJob: ManagedJob = {
      jobId,
      jobType,
      status: "initiating",
      progress: 0,
      createdAt: now,
      updatedAt: now,
      subscribers: new Set(),
      ...initialData,
    };
    this.jobs.set(jobId, newJob);

    // Don't connect to WebSocket if the job is already completed (e.g., standard research)
    if (newJob.status !== "completed") {
      this.connectToJobInternal(jobId, jobType);
    }

    this.notifyGlobalSubscribers();
    debugLog(
      `Job ${jobId} initiated of type ${jobType} with status ${newJob.status}`,
    );
  }

  /**
   * Apply a status/progress/result/error update to a job. Shared by both
   * the WebSocket onMessage path and the REST polling fallback path.
   */
  private applyJobUpdate(jobId: string, data: any) {
    const currentJob = this.jobs.get(jobId);
    if (!currentJob) {
      return;
    }

    if (data.status) {
      currentJob.status = data.status;
    }
    if (data.progress !== undefined) {
      currentJob.progress = data.progress;
    }
    if (data.result) {
      currentJob.result = data.result;
    }
    if (data.error) {
      currentJob.error = normalizeErrorValue(data.error);
    }

    currentJob.updatedAt = Date.now();
    this.notifyJobSubscribers(currentJob);
    this.notifyGlobalSubscribers();
  }

  private stopPolling(jobId: string) {
    const job = this.jobs.get(jobId);
    if (job?.pollTimer) {
      clearInterval(job.pollTimer);
      job.pollTimer = undefined;
      job.pollFailures = 0;
    }
  }

  private startPollingFallback(jobId: string) {
    const job = this.jobs.get(jobId);
    if (!job || job.pollTimer) {
      return; // Already polling, or job gone
    }

    debugLog(`JobManager: Starting REST polling fallback for job ${jobId}`);
    job.pollFailures = 0;

    job.pollTimer = setInterval(async () => {
      const currentJob = this.jobs.get(jobId);
      if (!currentJob) {
        this.stopPolling(jobId);
        return;
      }

      try {
        const status = await fetchResearchJobStatus(jobId);
        currentJob.pollFailures = 0;
        this.applyJobUpdate(jobId, status);

        if (TERMINAL_STATUSES.has(String(status?.status))) {
          this.stopPolling(jobId);
        }
      } catch (error) {
        // The backend answered but no longer knows this job: job state is
        // process-local, so a restart lost it (Stage 6). Terminal truth
        // beats retrying into the same 404 five times.
        const message = error instanceof Error ? error.message : String(error);
        if (/not found/i.test(message)) {
          this.stopPolling(jobId);
          this.applyJobUpdate(jobId, {
            status: "interrupted",
            error: INTERRUPTED_MESSAGE,
          });
          return;
        }

        currentJob.pollFailures = (currentJob.pollFailures || 0) + 1;
        errorLog(
          `JobManager: Poll failure ${currentJob.pollFailures}/${MAX_POLL_FAILURES} for job ${jobId}`,
          error,
        );

        if (currentJob.pollFailures >= MAX_POLL_FAILURES) {
          this.stopPolling(jobId);
          currentJob.status = "failed";
          currentJob.error =
            "Lost contact with the server — the job may still be running. Please refresh.";
          currentJob.updatedAt = Date.now();
          this.notifyJobSubscribers(currentJob);
          this.notifyGlobalSubscribers();
        }
      }
    }, POLL_INTERVAL_MS);
  }

  private connectToJobInternal(jobId: string, jobType: string) {
    const job = this.jobs.get(jobId);
    if (!job) {
      errorLog(`JobManager: Cannot connect to non-existent job ${jobId}`);
      return;
    }

    const callbacks: JobWebSocketCallbacks = {
      onOpen: () => {
        // A live socket takes over; never run a poller alongside it.
        this.stopPolling(jobId);
        const currentJob = this.jobs.get(jobId);
        if (currentJob) {
          currentJob.status = "connected";
          currentJob.updatedAt = Date.now();
          this.notifyJobSubscribers(currentJob);
          this.notifyGlobalSubscribers();
        }
      },
      onMessage: (data: any) => {
        this.applyJobUpdate(jobId, data);
      },
      onClose: () => {
        const currentJob = this.jobs.get(jobId);
        if (currentJob) {
          // Do not remove the job, just mark as disconnected or update
          // status — but never flip a terminal job back to active.
          if (!TERMINAL_STATUSES.has(currentJob.status)) {
            currentJob.status = "disconnected";
          }
          currentJob.updatedAt = Date.now();
          // currentJob.connection = undefined; // Clear the connection object
          this.notifyJobSubscribers(currentJob);
          this.notifyGlobalSubscribers();
        }
      },
      onError: (error: string) => {
        const currentJob = this.jobs.get(jobId);
        if (currentJob) {
          currentJob.status = "error";
          currentJob.error = normalizeErrorValue(error);
          currentJob.updatedAt = Date.now();

          // If job not found on server, disconnect to prevent reconnection
          // loops — and since job state is process-local, "not found" for a
          // job we initiated means a restart lost it (Stage 6).
          if (error.includes("not found")) {
            debugLog(`Job ${jobId} not found on server, disconnecting`);
            currentJob.connection = undefined;
            currentJob.status = "interrupted";
            currentJob.error = INTERRUPTED_MESSAGE;
          }

          this.notifyJobSubscribers(currentJob);
          this.notifyGlobalSubscribers();
        }
      },
      onFallback: () => {
        debugLog(`JobManager: WebSocket fallback triggered for job ${jobId}`);
        this.startPollingFallback(jobId);
      },
    };

    try {
      const connection = connectToJob(jobId, jobType, callbacks);
      job.connection = connection;
      job.updatedAt = Date.now();
      job.status = "connecting"; // Update status to better represent the current state
      this.notifyJobSubscribers(job);
      this.notifyGlobalSubscribers();
    } catch (error) {
      errorLog(
        `JobManager: Failed to connect WebSocket for job ${jobId}`,
        error,
      );
      if (job) {
        job.status = "error";
        job.error = error instanceof Error ? error.message : String(error);
        job.updatedAt = Date.now();
        this.notifyJobSubscribers(job);
        this.notifyGlobalSubscribers();
      }
    }
  }

  private notifyJobSubscribers(job: ManagedJob) {
    job.subscribers.forEach((cb) => {
      try {
        cb(job);
      } catch (e) {
        errorLog(`Error in job subscriber for ${job.jobId}`, e);
      }
    });
  }

  private notifyGlobalSubscribers() {
    this.globalSubscribers.forEach((cb) => {
      try {
        cb(new Map(this.jobs)); // Provide a copy to prevent direct mutation
      } catch (e) {
        errorLog(`Error in global subscriber`, e);
      }
    });
  }

  public subscribe(
    jobId: string,
    callback: (job: ManagedJob) => void,
  ): () => void {
    const job = this.jobs.get(jobId);
    if (job) {
      job.subscribers.add(callback);
      try {
        callback(job); // Immediately call with current state
      } catch (e) {
        errorLog(
          `Error in job subscriber callback (immediate call) for ${jobId}`,
          e,
        );
      }
    } else {
      // Optionally, queue the subscription if job is expected to be initiated soon
      // Or log a warning/error
      debugLog(
        `JobManager: Subscribing to a job (${jobId}) that has not been initiated yet.`,
      );
      // Create a placeholder job to hold subscribers until initiateJob is called
      const placeholderJob: ManagedJob = {
        jobId,
        jobType: "unknown", // Or handle this case explicitly
        status: "pending_initiation",
        progress: 0,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        subscribers: new Set([callback]),
      };
      this.jobs.set(jobId, placeholderJob);
    }

    return () => {
      const currentJob = this.jobs.get(jobId);
      if (currentJob) {
        currentJob.subscribers.delete(callback);
      }
    };
  }

  public subscribeToAll(
    callback: (jobs: Map<string, ManagedJob>) => void,
  ): () => void {
    this.globalSubscribers.add(callback);
    try {
      callback(new Map(this.jobs)); // Immediately call with current state
    } catch (e) {
      errorLog(`Error in global subscriber callback (immediate call)`, e);
    }
    return () => {
      this.globalSubscribers.delete(callback);
    };
  }

  public getJob(jobId: string): ManagedJob | undefined {
    return this.jobs.get(jobId);
  }

  public getAllJobs(): Map<string, ManagedJob> {
    return new Map(this.jobs); // Return a copy
  }

  public disconnectJob(jobId: string) {
    this.stopPolling(jobId);
    const job = this.jobs.get(jobId);
    if (job && job.connection) {
      debugLog(`JobManager: Disconnecting job ${jobId}`);
      job.connection.disconnect();
      // The onClose callback in connectToJobInternal should handle status updates
    } else {
      debugLog(
        `JobManager: No active connection to disconnect for job ${jobId}`,
      );
    }
  }

  public clearJob(jobId: string) {
    debugLog(`JobManager: Clearing job ${jobId}`);
    this.stopPolling(jobId);
    this.disconnectJob(jobId); // Ensure connection is closed first
    const jobExisted = this.jobs.delete(jobId);
    if (jobExisted) {
      this.notifyGlobalSubscribers();
    } else {
      debugLog(`JobManager: Attempted to clear non-existent job ${jobId}`);
    }
  }
}

const jobManager = new JobManager();
export default jobManager;
