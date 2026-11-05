"use client";
// The outbox in localStorage (app/lib/outbox.ts): review texts whose transaction is confirmed
// but that the server has not accepted yet. Flushed on every page load and every 20 s.
// An entry whose send() threw is kept as `unconfirmed` until the Review account appears (then it
// is sent) or the transaction can no longer land (then it is dropped): app/lib/unconfirmed.ts.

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
import { unconfirmedFrom } from "../unconfirmed";
import { dropPhotos, markPhotosReady } from "./photo-outbox";
import { type Probe, resolveUnconfirmed, useProbe } from "./unconfirmed-probe";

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

/**
 * Throws if an earlier attempt for this review is still unconfirmed: it may yet land with its own
 * text, salt and photos, which a new attempt must not overwrite. Call before saving photos.
 */
export function assertReviewFree(review: string) {
  if (read().some((e) => e.review === review && e.unconfirmed))
    throw new Error(
      "Your previous attempt may still land on Solana. Wait up to 3 minutes: if it landed, your review will appear on the session page."
    );
}

export function queueReviewText(entry: OutboxEntry) {
  assertReviewFree(entry.review);
  write(putEntry(read(), entry));
}

/** Nothing was signed (an error before the wallet): the queued entry can go. */
export function removeQueued(review: string) {
  write(removeEntry(read(), review));
  void dropPhotos(review);
}

/** send() threw: keep text, salt and photos, marked unconfirmed. */
export function markReviewUnconfirmed(review: string, err: unknown) {
  const u = unconfirmedFrom(err, Date.now());
  write(read().map((e) => (e.review === review ? { ...e, unconfirmed: u } : e)));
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
export async function flushOutbox(probe: Probe) {
  if (flushing) return;
  flushing = true;
  try {
    const now = Date.now();
    const actions = await resolveUnconfirmed(
      read()
        .filter((e) => e.unconfirmed)
        .map((e) => ({ key: e.review, u: e.unconfirmed! })),
      probe,
      now
    );
    for (const e of read()) {
      if (expired(e, now)) {
        write(removeEntry(read(), e.review));
        await dropPhotos(e.review);
        continue;
      }
      if (e.unconfirmed) {
        const a = actions.get(e.review) ?? "wait";
        if (a === "wait") continue;
        if (a === "drop") {
          await dropPhotos(e.review);
          write(removeEntry(read(), e.review));
          continue;
        }
        // The Review account exists: write_review landed. From now on, a normal entry.
        const landed: OutboxEntry = { ...e };
        delete landed.unconfirmed;
        write(putEntry(read(), landed));
        await sendEntry(landed);
        continue;
      }
      await sendEntry(e);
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
  const probe = useProbe();
  useEffect(() => {
    if (!pending) return;
    void flushOutbox(probe);
    const t = setInterval(() => void flushOutbox(probe), 20_000);
    return () => clearInterval(t);
  }, [pending, probe]);
  return null;
}
