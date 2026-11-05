"use client";
// The outbox in localStorage (app/lib/outbox.ts): review texts whose transaction is confirmed
// but that the server has not accepted yet. Flushed on every page load and every 20 s.

import { useEffect, useSyncExternalStore } from "react";
import {
  OUTBOX_KEY,
  type OutboxEntry,
  afterPost,
  expired,
  parseOutbox,
  putEntry,
  removeEntry,
} from "../outbox";
import { dropPhotos, markPhotosReady } from "./photo-outbox";

const listeners = new Set<() => void>();
let cache: { raw: string | null; list: OutboxEntry[] } = {
  raw: null,
  list: [],
};

function read(): OutboxEntry[] {
  const raw = localStorage.getItem(OUTBOX_KEY);
  if (raw !== cache.raw) cache = { raw, list: parseOutbox(raw) };
  return cache.list;
}

function write(list: OutboxEntry[]) {
  if (list.length) localStorage.setItem(OUTBOX_KEY, JSON.stringify(list));
  else localStorage.removeItem(OUTBOX_KEY);
  listeners.forEach((l) => l());
}

export function queueReviewText(entry: OutboxEntry) {
  write(putEntry(read(), entry));
}

export function removeQueued(review: string) {
  write(removeEntry(read(), review));
  void dropPhotos(review);
}

/** Tries to send one entry. Returns "done", "drop" or "keep" and updates the outbox. */
export async function sendEntry(
  e: OutboxEntry
): Promise<{ result: "done" | "drop" | "keep"; error?: string }> {
  let status: number | "network";
  let error: string | undefined;
  try {
    const res = await fetch("/api/reviews", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        review: e.review,
        text: e.text,
        salt: e.salt,
        photos: e.photos ?? [],
      }),
    });
    status = res.status;
    if (!res.ok)
      error = ((await res.json().catch(() => ({}))) as { error?: string })
        .error;
  } catch {
    status = "network";
    error = "Network error";
  }
  const result = afterPost(status);
  // Photos first, then the text entry: if the tab closes in between, the entry is sent again
  // (idempotent) and the photos still get their flag.
  if (result === "done") await markPhotosReady(e.review).catch(() => {});
  if (result === "drop") await dropPhotos(e.review);
  if (result !== "keep") write(removeEntry(read(), e.review));
  return { result, error };
}

let flushing = false;
export async function flushOutbox() {
  if (flushing) return;
  flushing = true;
  try {
    const now = Date.now();
    for (const e of read()) {
      if (expired(e, now)) write(removeEntry(read(), e.review));
      else await sendEntry(e);
    }
  } finally {
    flushing = false;
  }
}

const EMPTY: OutboxEntry[] = [];
export function useOutbox(): OutboxEntry[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => EMPTY
  );
}

/** Mounted once in Providers. */
export function OutboxRunner() {
  const pending = useOutbox().length;
  useEffect(() => {
    if (!pending) return;
    void flushOutbox();
    const t = setInterval(() => void flushOutbox(), 20_000);
    return () => clearInterval(t);
  }, [pending]);
  return null;
}
