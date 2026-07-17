/**
 * Timing utilities for managing UI transitions in research and analysis jobs
 *
 * This module provides functions for creating natural-feeling UI transitions
 * even when backend processing happens too quickly or inconsistently.
 */

// Minimum durations for each phase (in milliseconds)
export const MIN_PHASE_DURATIONS = {
  planning: 3000, // Allow time to see the planning phase, but not too long
  searching: 10000, // Searches should feel like they take effort
  individual_search: 3000, // Minimum time for each individual search
  query_visibility: 3000, // Minimum time each query should be visible
  query_completion: 2500, // Minimum time to show completed state
  synthesizing: 5000, // Analysis phase should feel substantial but not drag
};

// Delay utility for creating controlled timing
export const delay = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

// Random delay within a range
export const randomDelay = (min: number, max: number): Promise<void> =>
  delay(Math.floor(Math.random() * (max - min + 1) + min));

// Generate a sequence of slightly randomized but always increasing durations
export const generateStaggeredTimings = (
  count: number,
  minSpacing: number = 800,
  maxSpacing: number = 2000,
  baseDelay: number = 1000,
): number[] => {
  // Start with a base delay
  let current = baseDelay;
  const timings: number[] = [];

  for (let i = 0; i < count; i++) {
    // Add current timing
    timings.push(current);

    // Add a random amount for the next item
    const randomSpacing = Math.floor(
      Math.random() * (maxSpacing - minSpacing + 1) + minSpacing,
    );
    current += randomSpacing;
  }

  return timings;
};

// Phase timer storage
interface PhaseTimer {
  startTime: number;
  minDuration: number;
  complete: boolean;
}

export class ControlledTiming {
  private phaseTimers: Record<string, PhaseTimer> = {};

  // Start timing a phase
  startPhase(phase: string, minDuration: number): void {
    this.phaseTimers[phase] = {
      startTime: Date.now(),
      minDuration,
      complete: false,
    };
  }

  // Check if enough time has elapsed for a phase
  async waitForPhaseMinimum(phase: string): Promise<void> {
    const timer = this.phaseTimers[phase];
    if (!timer) return;

    const elapsed = Date.now() - timer.startTime;
    if (elapsed < timer.minDuration) {
      await delay(timer.minDuration - elapsed);
    }

    this.phaseTimers[phase].complete = true;
  }

  // NOTE: generateCompletionSequence method was removed as it was not used anywhere

  // Mark a phase as complete
  completePhase(phase: string): void {
    if (this.phaseTimers[phase]) {
      this.phaseTimers[phase].complete = true;
    }
  }

  // Reset all timers
  reset(): void {
    this.phaseTimers = {};
  }
}

// Export a singleton instance for use throughout the application
export const timingController = new ControlledTiming();
