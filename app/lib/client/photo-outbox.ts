"use client";
// Photo bytes waiting for PUT /api/photos/:owner/:position. localStorage cannot hold 6 MB, so the
// bytes live in IndexedDB (a database inside the browser that stores Blobs).
//
// Life of a record:
//   1. savePhotos, BEFORE the transaction (like the text in the outbox). If IndexedDB fails, the
//      form does not send the transaction: once metadata_hash or content_hash is on-chain, lost
//      photos can never be uploaded again.
//   2. markPhotosReady, once POST /api/meta or /api/reviews accepted the text and the sha256 list
//      (the server then holds a reservation per photo). Only ready records are uploaded.
//   3. Deleted after the upload, after a refusal that can never succeed, after a refused text
//      (dropPhotos), or after 7 days.
// Flushed on every page load and every 20 s while ready records exist (PhotoOutboxRunner).

import { useEffect, useSyncExternalStore } from "react";
import { OUTBOX_MAX_AGE_MS, photoAfterPut } from "../outbox";

const DB = "proofly";
const STORE = "photos";

export type PhotoRecord = {
  key: string; // `${owner}:${position}`
  owner: string;
  position: number;
  sha256: string;
  blob: Blob;
  ready: boolean;
  at: number;
};

let dbPromise: Promise<IDBDatabase> | null = null;
function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined")
      return reject(new Error("This browser has no IndexedDB"));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const store = req.result.createObjectStore(STORE, { keyPath: "key" });
      store.createIndex("owner", "owner");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB failed"));
  }).catch((e) => {
    dbPromise = null;
    throw e;
  });
  return dbPromise;
}

/** Runs `fn` in one transaction and resolves when the transaction is committed. */
async function tx<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T> | void
): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(req ? req.result : undefined);
    t.onerror = () => reject(t.error ?? new Error("IndexedDB failed"));
    t.onabort = () => reject(t.error ?? new Error("IndexedDB aborted"));
  });
}

const listeners = new Set<() => void>();
let readyCount = 0;
function notify() {
  void allRecords()
    .then((all) => {
      readyCount = all.filter((r) => r.ready).length;
    })
    .catch(() => {
      readyCount = 0;
    })
    .finally(() => listeners.forEach((l) => l()));
}

async function allRecords(): Promise<PhotoRecord[]> {
  return ((await tx("readonly", (s) => s.getAll())) as PhotoRecord[]) ?? [];
}

async function ownerRecords(owner: string): Promise<PhotoRecord[]> {
  return (
    ((await tx("readonly", (s) =>
      s.index("owner").getAll(owner)
    )) as PhotoRecord[]) ?? []
  ).sort((a, b) => a.position - b.position);
}

/** Step 1: replaces any records of this owner. Throws if IndexedDB cannot keep them. */
export async function savePhotos(
  owner: string,
  photos: { blob: Blob; sha256: string }[]
): Promise<void> {
  if (photos.length === 0) return;
  const at = Date.now();
  await tx("readwrite", (s) => {
    for (let p = 0; p < 3; p++) s.delete(`${owner}:${p}`);
    photos.forEach((ph, position) =>
      s.put({
        key: `${owner}:${position}`,
        owner,
        position,
        sha256: ph.sha256,
        blob: ph.blob,
        ready: false,
        at,
      } satisfies PhotoRecord)
    );
  });
  notify();
}

/** Step 2: the server holds the reservations now. */
export async function markPhotosReady(owner: string): Promise<void> {
  const recs = await ownerRecords(owner).catch(() => []);
  if (recs.length === 0) return;
  await tx("readwrite", (s) => {
    for (const r of recs) s.put({ ...r, ready: true });
  });
  notify();
}

export async function dropPhotos(owner: string): Promise<void> {
  await tx("readwrite", (s) => {
    for (let p = 0; p < 3; p++) s.delete(`${owner}:${p}`);
  }).catch(() => {});
  notify();
}

async function dropOne(key: string) {
  await tx("readwrite", (s) => s.delete(key)).catch(() => {});
}

/** PUTs one record. Returns "done", "drop" or "keep" and updates IndexedDB. */
async function sendPhoto(
  r: PhotoRecord
): Promise<{ result: "done" | "drop" | "keep"; error?: string }> {
  let status: number | "network";
  let error: string | undefined;
  try {
    const res = await fetch(`/api/photos/${r.owner}/${r.position}`, {
      method: "PUT",
      headers: { "content-type": "image/jpeg" },
      body: r.blob,
    });
    status = res.status;
    if (!res.ok)
      error = ((await res.json().catch(() => ({}))) as { error?: string })
        .error;
  } catch {
    status = "network";
    error = "Network error";
  }
  const result = photoAfterPut(status);
  if (result !== "keep") await dropOne(r.key);
  return { result, error };
}

export type PhotoUploadResult = {
  done: number;
  kept: number;
  dropped: number;
  error?: string;
};

/** Uploads the ready photos of one owner now (the form calls this right after the text). */
export async function uploadPhotos(owner: string): Promise<PhotoUploadResult> {
  const out: PhotoUploadResult = { done: 0, kept: 0, dropped: 0 };
  let recs: PhotoRecord[] = [];
  try {
    recs = await ownerRecords(owner);
  } catch {
    return out;
  }
  for (const r of recs) {
    if (!r.ready) continue;
    const { result, error } = await sendPhoto(r);
    if (result === "done") out.done++;
    else if (result === "keep") out.kept++;
    else out.dropped++;
    if (error) out.error = error;
  }
  notify();
  return out;
}

let flushing = false;
export async function flushPhotos() {
  if (flushing) return;
  flushing = true;
  try {
    const now = Date.now();
    for (const r of await allRecords()) {
      if (now - r.at > OUTBOX_MAX_AGE_MS) await dropOne(r.key);
      else if (r.ready) await sendPhoto(r);
    }
  } catch {
    // IndexedDB unavailable: nothing was saved, nothing to send
  } finally {
    flushing = false;
    notify();
  }
}

/** How many ready photos still wait for the server. */
export function usePendingPhotos(): number {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => readyCount,
    () => 0
  );
}

/** Mounted once in Providers. PUT needs no sign-in: the reservation pins the bytes. */
export function PhotoOutboxRunner() {
  const pending = usePendingPhotos();
  useEffect(() => {
    void flushPhotos();
  }, []);
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(() => void flushPhotos(), 20_000);
    return () => clearInterval(t);
  }, [pending]);
  return null;
}
