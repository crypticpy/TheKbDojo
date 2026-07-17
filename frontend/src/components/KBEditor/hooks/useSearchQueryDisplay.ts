/**
 * Root Cause Analysis UI Progress Handler -- REFINED STAGGERING
 */
import { useState, useEffect, useCallback, useRef } from "react";
import { SearchQueryStatus } from "../types";
import { MIN_PHASE_DURATIONS, delay } from "../utils/timingUtils";
import { debugLog } from "../utils/debug";

export type DisplayStatus =
  | "pending"
  | "queued"
  | "starting"
  | "in_progress"
  | "completing"
  | "completed"
  | "failed";
export interface DisplaySearchQuery extends Omit<SearchQueryStatus, "status"> {
  query: string;
  status: DisplayStatus;
  displayIndex: number; // Ensure displayIndex is always present
  visibleSince?: number;
  completedAt?: number;
  characters?: number;
}

interface UseSearchQueryDisplayProps {
  actualQueries: SearchQueryStatus[] | undefined;
  rootCauseJobId: string | undefined;
  isJobActive: boolean; // Renamed from isSearching for clarity - true if job is running (queued, planning, searching, synthesizing)
}

const STAGGER_DELAY_MS = 750; // Delay between visual updates for queries

export function useSearchQueryDisplay({
  actualQueries,
  rootCauseJobId,
  isJobActive,
}: UseSearchQueryDisplayProps) {
  const [displayQueries, setDisplayQueries] = useState<DisplaySearchQuery[]>(
    [],
  );
  const [phase, setPhase] = useState<
    "idle" | "planning" | "searching" | "analyzing"
  >("idle");

  const phaseRef = useRef(phase);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const timers = useRef<NodeJS.Timeout[]>([]);
  const currentJobId = useRef<string | undefined>(undefined);
  const processingQueue = useRef<boolean>(false); // To prevent concurrent queue processing

  const clearAllTimers = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  const resetStateForNewJob = useCallback(
    (jobId: string) => {
      clearAllTimers();
      setDisplayQueries([]);
      setPhase("idle");
      currentJobId.current = jobId;
      processingQueue.current = false;
      debugLog(`[RCA_UI] State reset for new job: ${jobId}`);
    },
    [clearAllTimers],
  );

  // Effect 1: Handle Job Initialization (Idle -> Planning)
  useEffect(() => {
    if (
      rootCauseJobId &&
      isJobActive &&
      currentJobId.current !== rootCauseJobId
    ) {
      resetStateForNewJob(rootCauseJobId); // Sets phase to 'idle'
    } else if (
      !isJobActive &&
      phaseRef.current !== "idle" &&
      phaseRef.current !== "analyzing" &&
      rootCauseJobId
    ) {
      resetStateForNewJob(rootCauseJobId);
    }
  }, [rootCauseJobId, isJobActive, resetStateForNewJob]);

  // Effect 2: Planning Phase Logic (Idle -> Planning -> Searching)
  useEffect(() => {
    if (phase === "idle" && rootCauseJobId && isJobActive) {
      debugLog(`[RCA_UI] Starting planning phase for job: ${rootCauseJobId}`);
      setPhase("planning");
      const planningTimer = setTimeout(() => {
        if (
          phaseRef.current === "planning" &&
          currentJobId.current === rootCauseJobId
        ) {
          debugLog(
            `[RCA_UI] Planning phase complete. Transitioning to searching.`,
          );
          setPhase("searching");
        }
      }, MIN_PHASE_DURATIONS.planning);
      timers.current.push(planningTimer);
    }
  }, [phase, rootCauseJobId, isJobActive]);

  // Effect 3: Initialize and Update Display Queries based on Actual Queries and Phase
  useEffect(() => {
    if (phase === "searching" && actualQueries && actualQueries.length > 0) {
      if (displayQueries.length === 0) {
        // Initialize display queries
        debugLog(
          `[RCA_UI] Initializing display queries for searching phase. Count: ${actualQueries.length}`,
        );
        setDisplayQueries(
          actualQueries.map((q, idx) => ({
            ...q,
            status: "pending", // Start all as pending
            displayIndex: idx,
            characters: q.characters || 0,
          })),
        );
      } else {
        // Update existing display queries (primarily for character counts if status hasn't changed)
        setDisplayQueries((prevDisplayQueries) =>
          prevDisplayQueries.map((dq) => {
            const correspondingActual = actualQueries.find(
              (aq) => aq.index === dq.index,
            );
            if (
              correspondingActual &&
              dq.status !== "completed" &&
              dq.status !== "failed"
            ) {
              return {
                ...dq,
                characters: correspondingActual.characters || dq.characters,
                // Do not change status here, let the stagger effect handle it
              };
            }
            return dq;
          }),
        );
      }
    } else if (phase !== "searching" && displayQueries.length > 0) {
      // If not in searching phase but displayQueries exist, clear them (e.g., job ended)
      // setDisplayQueries([]); // This might be too aggressive, handled by resetStateForNewJob
    }
  }, [phase, actualQueries, displayQueries.length]);

  // Effect 4: Staggered visual transition of queries (Pending -> InProgress -> Completed/Failed)
  useEffect(() => {
    if (
      phase !== "searching" ||
      processingQueue.current ||
      !displayQueries.length
    ) {
      return;
    }

    const processNextInQueue = async () => {
      if (processingQueue.current) {
        return;
      }
      processingQueue.current = true;

      let updated = false;

      // 1. Process pending to in_progress
      const pendingQueryIndex = displayQueries.findIndex(
        (dq) => dq.status === "pending",
      );
      if (pendingQueryIndex !== -1) {
        await delay(STAGGER_DELAY_MS / 2); // Shorter delay for pending -> in_progress
        setDisplayQueries((prev) => {
          const newDisplay = [...prev];
          if (
            newDisplay[pendingQueryIndex] &&
            newDisplay[pendingQueryIndex].status === "pending"
          ) {
            newDisplay[pendingQueryIndex].status = "in_progress";
            newDisplay[pendingQueryIndex].visibleSince = Date.now();
            debugLog(
              `[RCA_UI] STAGGER: Query ${newDisplay[pendingQueryIndex].displayIndex} (${newDisplay[pendingQueryIndex].query}) -> in_progress`,
            );
            updated = true;
            return newDisplay;
          }
          return prev;
        });
      } else {
        // 2. Process in_progress to completed/failed (if all are in_progress or done)
        const actualCompletedQuery = actualQueries?.find((aq) => {
          const dq = displayQueries.find((d) => d.index === aq.index);
          return (
            dq &&
            dq.status === "in_progress" &&
            (aq.status === "completed" || aq.status === "failed")
          );
        });

        if (actualCompletedQuery) {
          await delay(STAGGER_DELAY_MS);
          setDisplayQueries((prev) => {
            const newDisplay = [...prev];
            const dqIndex = newDisplay.findIndex(
              (d) => d.index === actualCompletedQuery.index,
            );
            if (
              dqIndex !== -1 &&
              newDisplay[dqIndex].status === "in_progress"
            ) {
              newDisplay[dqIndex].status =
                actualCompletedQuery.status as DisplayStatus; // completed or failed
              newDisplay[dqIndex].characters =
                actualCompletedQuery.characters ||
                newDisplay[dqIndex].characters;
              newDisplay[dqIndex].completedAt = Date.now();
              debugLog(
                `[RCA_UI] STAGGER: Query ${newDisplay[dqIndex].displayIndex} (${newDisplay[dqIndex].query}) -> ${newDisplay[dqIndex].status} (Chars: ${newDisplay[dqIndex].characters})`,
              );
              updated = true;
              return newDisplay;
            }
            return prev;
          });
        }
      }

      processingQueue.current = false;
      if (updated) {
        // If an update happened, schedule the next check.
        // This creates a loop that processes one query state change per STAGGER_DELAY_MS.
        const nextTimer = setTimeout(processNextInQueue, 50); // Small delay to allow state to propagate
        timers.current.push(nextTimer);
      } else {
        // No updates made, check if all are done to transition to analyzing
        const allVisuallyDone = displayQueries.every(
          (dq) => dq.status === "completed" || dq.status === "failed",
        );
        if (allVisuallyDone && displayQueries.length > 0) {
          debugLog(
            `[RCA_UI] All queries visually complete. Preparing for analysis phase.`,
          );
          const analysisTimer = setTimeout(() => {
            if (
              phaseRef.current === "searching" &&
              currentJobId.current === rootCauseJobId
            ) {
              setPhase("analyzing");
              debugLog(`[RCA_UI] Transitioning to analyzing phase.`);
            }
          }, MIN_PHASE_DURATIONS.query_completion); // Delay before moving to analysis
          timers.current.push(analysisTimer);
        }
      }
    };

    const initialTimer = setTimeout(processNextInQueue, 50); // Start the processing queue
    timers.current.push(initialTimer);

    return () => {
      // Clear timers specific to this effect if phase changes or component unmounts
      // clearAllTimers(); // This might be too broad, let resetStateForNewJob handle full clears
    };
  }, [phase, displayQueries, actualQueries, rootCauseJobId]);

  return {
    displayQueries,
    currentPhase: phase,
    isShowingResults: phase === "analyzing",
  };
}
