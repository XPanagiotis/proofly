"use client";
// Descriptions of new events and sessions waiting for POST /api/meta (flow Α, step 5). The
// create transaction is already confirmed and metadata_hash can never change (no update_metadata),
// so the text must not be lost: it stays in localStorage until the server accepts it.
// An empty description with no photos needs no POST: the server already answers "" for
// metadataHash(""). Photo bytes wait in IndexedDB (photo-outbox.ts) and are uploaded once the
// server has accepted the description and the sha256 list.
// Retried on every dashboard load and every 20 s while the dashboard is open.
// If the wallet's send() throws, the entry is NOT dropped: the transaction may still land until its
// blockhash expires. It is marked `unconfirmed` and dropped only when its account does not exist
// and the transaction can no longer land (app/lib/unconfirmed.ts); if the account appears, it is
// sent as usual.

import { useEffect, useSyncExternalStore } from "react";
import { isPhotoList } from "../outbox";
import { type Unconfirmed, isUnconfirmed, unconfirmedFrom } from "../unconfirmed";
import { type Probe, resolveUnconfirmed, useProbe } from "./unconfirmed-probe";
import { dropPhotos, markPhotosReady } from "./photo-outbox";

const KEY = "proofly:meta-outbox";
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export type MetaEntry = {
  account: string;
  description: string;
  /** sha256 hex of the photos, in order (optional: entries from before photos have none). */
  photos?: string[];
  at: number;
  /** Set when send() threw: the create transaction may or may not land. */
  unconfirmed?: Unconfirmed;
};

const listeners = new Set<() => void>();
let cache: { raw: string | null; list: MetaEntry[] } = { raw: null, list: [] };

function parse(raw: string | null): MetaEntry[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v)
      ? v.filter(
          (e): e is MetaEntry =>
            !!e &&
            typeof e.account === "string" &&
            typeof e.description === "string" &&
            typeof e.at === "number" &&
            isPhotoList(e.photos) &&
            isUnconfirmed(e.unconfirmed)
        )
      : [];
  } catch {
    return [];
  }
}

function read(): MetaEntry[] {
  const raw = localStorage.getItem(KEY);
  if (raw !== cache.raw) cache = { raw, list: parse(raw) };
  return cache.list;
}

function write(list: MetaEntry[]) {
  if (list.length) localStorage.setItem(KEY, JSON.stringify(list));
  else localStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}

function remove(account: string) {
  write(read().filter((e) => e.account !== account));
}

/**
 * Throws if an earlier attempt for the same account is still unconfirmed: its transaction may yet
 * land with its own description and photos, which a new attempt must not overwrite. Call it
 * before saving photos for the account.
 */
export function assertMetaFree(account: string) {
  if (read().some((e) => e.account === account && e.unconfirmed))
    throw new Error(
      "The previous attempt for this account may still land on Solana. Wait up to 3 minutes, then try again."
    );
}

/**
 * Queues a description and its photo list before the transaction is sent. An empty description
 * with no photos is not queued.
 */
export function queueMeta(
  account: string,
  description: string,
  photos: string[] = []
) {
  assertMetaFree(account);
  if (!description && photos.length === 0) return;
  write([
    ...read().filter((e) => e.account !== account),
    { account, description, photos, at: Date.now() },
  ]);
}

/** Nothing was signed (an error before the wallet): the queued entry can go. */
export function dropQueuedMeta(account: string) {
  remove(account);
  void dropPhotos(account);
}

/** send() threw: keep the entries, marked unconfirmed (see the top of this file). */
export function markMetaUnconfirmed(accounts: string[], err: unknown) {
  const u = unconfirmedFrom(err, Date.now());
  write(
    read().map((e) => (accounts.includes(e.account) ? { ...e, unconfirmed: u } : e))
  );
}

/**
 * 2xx → stored; 400 / 403 / 422 → can never succeed, dropped; anything else (401 signed out,
 * 404 before the server's RPC sees the account, 429, 5xx, network) → kept for a retry.
 */
export function metaAfterPost(
  status: number | "network"
): "done" | "drop" | "keep" {
  if (status === "network") return "keep";
  if (status >= 200 && status < 300) return "done";
  if (status === 400 || status === 403 || status === 422) return "drop";
  return "keep";
}

/** Fired on a 401 from POST /api/meta: the sign-in cookie expired; useIssuerAuth shows "Sign in". */
export const SIGNED_OUT_EVENT = "proofly:signed-out";

export async function sendMeta(
  e: MetaEntry
): Promise<{ result: "done" | "drop" | "keep"; error?: string }> {
  let status: number | "network";
  let error: string | undefined;
  try {
    const res = await fetch(`/api/meta/${e.account}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        description: e.description,
        photos: e.photos ?? [],
      }),
    });
    status = res.status;
    if (status === 401) window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
    if (!res.ok)
      error = ((await res.json().catch(() => ({}))) as { error?: string })
        .error;
  } catch {
    status = "network";
    error = "Network error";
  }
  const result = metaAfterPost(status);
  // Photos first, then the entry (see app/lib/client/outbox.ts).
  if (result === "done") await markPhotosReady(e.account).catch(() => {});
  if (result === "drop") await dropPhotos(e.account);
  if (result !== "keep") remove(e.account);
  return { result, error };
}

/** Sends a queued description, retrying a few times (the server's RPC may lag a second or two). */
export async function sendMetaWithRetry(account: string) {
  for (let i = 0; i < 4; i++) {
    const e = read().find((x) => x.account === account);
    if (!e) return { result: "done" as const };
    const r = await sendMeta(e);
    if (r.result !== "keep" || i === 3) return r;
    await new Promise((res) => setTimeout(res, 1500 * (i + 1)));
  }
  return { result: "keep" as const };
}

let flushing = false;
async function flush(probe: Probe) {
  if (flushing) return;
  flushing = true;
  try {
    const now = Date.now();
    const unconfirmed = read().filter((e) => e.unconfirmed);
    const actions = await resolveUnconfirmed(
      unconfirmed.map((e) => ({ key: e.account, u: e.unconfirmed! })),
      probe,
      now
    );
    for (const e of read()) {
      if (now - e.at > MAX_AGE_MS) {
        remove(e.account);
        await dropPhotos(e.account);
        continue;
      }
      if (e.unconfirmed) {
        const a = actions.get(e.account) ?? "wait";
        if (a === "wait") continue;
        if (a === "drop") {
          await dropPhotos(e.account);
          remove(e.account);
          continue;
        }
        // The account exists: the transaction landed. From now on, a normal entry.
        const landed: MetaEntry = { ...e };
        delete landed.unconfirmed;
        write(read().map((x) => (x.account === e.account ? landed : x)));
        await sendMeta(landed);
        continue;
      }
      await sendMeta(e);
    }
  } finally {
    flushing = false;
  }
}

const EMPTY: MetaEntry[] = [];
export function useMetaOutbox(): MetaEntry[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => EMPTY
  );
}

/** Mounted on the dashboard while the issuer is signed in (POST /api/meta needs the cookie). */
export function useMetaOutboxRunner(enabled: boolean) {
  const pending = useMetaOutbox().length;
  const probe = useProbe();
  useEffect(() => {
    if (!enabled || !pending) return;
    void flush(probe);
    const t = setInterval(() => void flush(probe), 20_000);
    return () => clearInterval(t);
  }, [enabled, pending, probe]);
}
