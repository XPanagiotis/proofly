"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  HIDDEN_AUTHORS_KEY,
  parseHiddenAuthors,
  toggleHiddenAuthor,
} from "../hidden-authors";

const EMPTY: readonly string[] = [];
const listeners = new Set<() => void>();
let cached: { raw: string | null; list: readonly string[] } | undefined;

function read(): string | null {
  try {
    return localStorage.getItem(HIDDEN_AUTHORS_KEY);
  } catch {
    return null; // storage blocked: nothing is hidden
  }
}

/** The same array until the stored text changes, as useSyncExternalStore requires. */
function snapshot(): readonly string[] {
  const raw = read();
  if (!cached || cached.raw !== raw)
    cached = { raw, list: parseHiddenAuthors(raw) };
  return cached.list;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener); // another tab
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** The authors hidden on this device, and the Hide / Unhide action. */
export function useHiddenAuthors() {
  const hidden = useSyncExternalStore(subscribe, snapshot, () => EMPTY);
  const toggle = useCallback((author: string) => {
    try {
      localStorage.setItem(
        HIDDEN_AUTHORS_KEY,
        JSON.stringify(toggleHiddenAuthor(snapshot(), author))
      );
    } catch {
      return; // storage blocked: the list stays as it is
    }
    listeners.forEach((l) => l());
  }, []);
  return { hidden, toggle };
}
