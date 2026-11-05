"use client";
// One chain read for the unconfirmed outbox entries (app/lib/unconfirmed.ts): which accounts exist
// (getMultipleAccounts, 100 per call) and, only if some entry knows its lastValidBlockHeight, the
// current block height. A failed read gives null: the entries then wait, never drop.

import type {
  Address,
  GetBlockHeightApi,
  GetMultipleAccountsApi,
  Rpc,
} from "@solana/kit";
import { useMemo } from "react";
import { type Unconfirmed, unconfirmedAction } from "../unconfirmed";
import { useSolanaClient } from "../solana-client-context";

export type ProbeRpc = Rpc<GetMultipleAccountsApi & GetBlockHeightApi>;
export type Probe = (
  accounts: string[],
  needHeight: boolean
) => Promise<{ exists: Map<string, boolean> | null; blockHeight: bigint | null }>;

export function makeProbe(rpc: ProbeRpc): Probe {
  return async (accounts, needHeight) => {
    let exists: Map<string, boolean> | null = new Map();
    try {
      for (let i = 0; i < accounts.length; i += 100) {
        const chunk = accounts.slice(i, i + 100);
        const { value } = await rpc
          .getMultipleAccounts(chunk as Address[], {
            encoding: "base64",
            commitment: "confirmed",
            dataSlice: { offset: 0, length: 0 },
          })
          .send();
        chunk.forEach((a, j) => exists!.set(a, value[j] !== null));
      }
    } catch {
      exists = null;
    }
    let blockHeight: bigint | null = null;
    if (needHeight && exists)
      try {
        blockHeight = await rpc.getBlockHeight({ commitment: "confirmed" }).send();
      } catch {
        blockHeight = null;
      }
    return { exists, blockHeight };
  };
}

export function useProbe(): Probe {
  const rpc = useSolanaClient().rpc;
  return useMemo(() => makeProbe(rpc), [rpc]);
}

/**
 * The action for each unconfirmed entry, from one probe. Entries without `unconfirmed` are not
 * included.
 */
export async function resolveUnconfirmed(
  entries: { key: string; u: Unconfirmed }[],
  probe: Probe,
  now = Date.now()
): Promise<Map<string, "send" | "drop" | "wait">> {
  const out = new Map<string, "send" | "drop" | "wait">();
  if (!entries.length) return out;
  const { exists, blockHeight } = await probe(
    entries.map((e) => e.key),
    entries.some((e) => e.u.lastValidBlockHeight !== undefined)
  );
  for (const e of entries)
    out.set(
      e.key,
      unconfirmedAction({
        u: e.u,
        exists: exists ? (exists.get(e.key) ?? null) : null,
        now,
        blockHeight,
      })
    );
  return out;
}
