"use client";
// Shows finished results one step at a time, and only after they exist: it never makes up a result,
// it only delays the display of one. With prefers-reduced-motion everything shows at once.

import { useEffect, useState, useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const m = window.matchMedia(QUERY);
  m.addEventListener("change", onChange);
  return () => m.removeEventListener("change", onChange);
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false
  );
}

/**
 * The current step, from 0 up to `steps`, one every `everyMs`. A new `run` (compared by identity)
 * starts again from 0; `run` null means there are no results yet, so the step stays 0.
 */
export function useReveal(
  run: object | null,
  steps: number,
  everyMs: number
): number {
  const reduced = useReducedMotion();
  const [state, setState] = useState<{ run: object | null; step: number }>({
    run: null,
    step: 0,
  });
  useEffect(() => {
    if (!run || reduced) return;
    let step = 0;
    const timer = setInterval(() => {
      step += 1;
      setState({ run, step });
      if (step >= steps) clearInterval(timer);
    }, everyMs);
    return () => clearInterval(timer);
  }, [run, steps, everyMs, reduced]);
  if (!run) return 0;
  if (reduced) return steps;
  return state.run === run ? state.step : 0;
}
