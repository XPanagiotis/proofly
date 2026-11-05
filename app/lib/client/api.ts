"use client";
// Browser data hooks. Lists come from the server (/api/index is cached 10 s); credentials and
// verification come straight from the RPC (app/lib/chain.ts).

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import useSWR from "swr";
import type { Address } from "@solana/kit";
import type { IndexData } from "../server/index-data";
import type { ReviewView } from "../server/reviews";
import type { PhotoView } from "../server/photos";
import { useSolanaClient } from "../solana-client-context";
import {
  type ChainRpc,
  participationCredentials,
  reviewsWithCredentials,
} from "../chain";
import type { OnChain } from "../card-checks";
import { LOCAL_TTL_MS, type LocalEntry, mergeLocal } from "../local-reviews";

export type MetaView = {
  account: string;
  kind: string;
  status: "active" | "removed" | "missing";
  description: string | null;
  removedReason: string | null;
  /** Photos of the current metadata_hash (older responses may not have the field). */
  photos?: PhotoView[];
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

/** GET or POST JSON; a non-2xx response throws ApiError with the server's message. */
export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
  });
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok)
    throw new ApiError(
      res.status,
      body.error ?? `Request failed (${res.status})`
    );
  return body as T;
}

export function useIndex() {
  return useSWR<IndexData & { covers?: Record<string, string> }>(
    "/api/index",
    api,
    { refreshInterval: 15_000 }
  );
}

export function useReviews(scope: { event: string } | { session: string }) {
  const q =
    "event" in scope ? `event=${scope.event}` : `session=${scope.session}`;
  const swr = useSWR<{ reviews: ReviewView[] }>(`/api/reviews?${q}`, api, {
    refreshInterval: 15_000,
  });
  const local = useLocalEntries();
  const now = useNow(5_000);
  const matches = (r: ReviewView) =>
    "event" in scope ? r.event === scope.event : r.session === scope.session;
  const reviews = swr.data
    ? mergeLocal(swr.data.reviews, local, now, matches)
    : undefined;
  return { ...swr, reviews };
}

/** Current time in ms, refreshed every `everyMs`. */
export function useNow(everyMs = 1_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

export function useMeta(account: string | undefined) {
  return useSWR<MetaView>(account ? `/api/meta/${account}` : null, api);
}

export function useRpc(): ChainRpc {
  return useSolanaClient().rpc;
}

/** This wallet's participation credentials for `sessions`, read from the RPC. */
export function useMyCredentials(
  wallet: Address | undefined,
  sessions: Address[]
) {
  const rpc = useRpc();
  return useSWR(
    wallet && sessions.length ? ["creds", wallet, sessions.join(",")] : null,
    () => participationCredentials(rpc, wallet!, sessions)
  );
}

/* ---- local entries: what this browser just wrote or withdrew (sessionStorage) ---- */

const LOCAL_KEY = "proofly:local-reviews";
const listeners = new Set<() => void>();
let cache: { raw: string | null; entries: LocalEntry[] } = {
  raw: null,
  entries: [],
};

function readLocal(): LocalEntry[] {
  const raw = sessionStorage.getItem(LOCAL_KEY);
  if (raw !== cache.raw) {
    let entries: LocalEntry[] = [];
    try {
      entries = raw ? (JSON.parse(raw) as LocalEntry[]) : [];
    } catch {
      entries = [];
    }
    cache = { raw, entries: Array.isArray(entries) ? entries : [] };
  }
  return cache.entries;
}

const EMPTY: LocalEntry[] = [];

function useLocalEntries(): LocalEntry[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    readLocal,
    () => EMPTY
  );
}

export function addLocalEntry(entry: LocalEntry) {
  const now = Date.now();
  const next = [
    ...readLocal().filter((e) => now - e.at <= LOCAL_TTL_MS),
    entry,
  ];
  sessionStorage.setItem(LOCAL_KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

export function useAddLocalEntry() {
  return useCallback((e: LocalEntry) => addLocalEntry(e), []);
}

/**
 * For the cyan chips of the review cards: each review's on-chain account and the credential it
 * points to, read from the RPC (getMultipleAccounts, 100 per call). Never the server's cache.
 */
export function useCardChain(reviews: string[]): (review: string) => OnChain {
  const rpc = useRpc();
  const key = [...new Set(reviews)].sort().join(",");
  const swr = useSWR(
    key ? ["card-chain", key] : null,
    () => reviewsWithCredentials(rpc, key.split(",") as Address[]),
    { revalidateOnFocus: false, refreshInterval: 60_000 }
  );
  return (review: string): OnChain => {
    if (swr.data) {
      const r = swr.data.reviews.get(review as Address) ?? null;
      return {
        status: "ok",
        review: r,
        credential: r ? (swr.data.credentials.get(r.credential) ?? null) : null,
      };
    }
    return swr.error ? { status: "error" } : { status: "loading" };
  }
}
