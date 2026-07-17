// frontend/src/components/KBEditor/hooks/jobs/useLaunchGuard.ts
// In-flight launch guard (WP-4.1): at most one launch per job kind.

import { useCallback, useRef, useState } from "react";
import { debugLog } from "../../utils/debug";
import type { JobKind } from "./types";

export interface LaunchGuard {
  submitting: ReadonlySet<JobKind>;
  guardLaunch: <A extends unknown[]>(
    kind: JobKind,
    launch: (...args: A) => Promise<void>,
  ) => (...args: A) => Promise<void>;
}

export function useLaunchGuard(): LaunchGuard {
  // In-flight launch guard: the ref gives a synchronous check (a double
  // click lands before React re-renders), the state drives button
  // disabling in the panel.
  const submittingRef = useRef<Set<JobKind>>(new Set());
  const [submitting, setSubmitting] = useState<ReadonlySet<JobKind>>(
    new Set(),
  );

  const markSubmitting = useCallback((kind: JobKind, active: boolean) => {
    const next = new Set(submittingRef.current);
    if (active) {
      next.add(kind);
    } else {
      next.delete(kind);
    }
    submittingRef.current = next;
    setSubmitting(next);
  }, []);

  // Wraps a job launcher so only one launch per kind can be in flight.
  const guardLaunch = useCallback(
    <A extends unknown[]>(
      kind: JobKind,
      launch: (...args: A) => Promise<void>,
    ) =>
      async (...args: A): Promise<void> => {
        if (submittingRef.current.has(kind)) {
          debugLog(`Ignoring duplicate ${kind} launch while one is in flight`);
          return;
        }
        markSubmitting(kind, true);
        try {
          await launch(...args);
        } finally {
          markSubmitting(kind, false);
        }
      },
    [markSubmitting],
  );

  return { submitting, guardLaunch };
}
