// Data of /api/index: issuers, events, sessions and reviews from the chain, decoded to JSON
// (docs/spec.md, "Off-chain server"). One getProgramAccounts per type, filtered by discriminator,
// cached 10 seconds per instance, so lists stay under Helius' 5 getProgramAccounts per second.
// Verification in the browser reads the RPC directly, never this cache. No `server-only` (pure).

import { type Address, unwrapOption } from "@solana/kit";
import { EventKind, REVIEWS_PROGRAM_ADDRESS } from "../../generated/reviews";
import { toHex } from "../hash";
import {
  type AccountKind,
  type RawAccount,
  base64Bytes,
  discriminatorBase58,
  tryDecode,
} from "./accounts";
import type { ServerRpc } from "./rpc";

export const INDEX_TTL_MS = 10_000;

export type IssuerDto = {
  address: Address;
  creator: Address;
  authority: Address;
  claimSigner: Address | null;
  name: string;
};
export type EventDto = {
  address: Address;
  issuer: Address;
  eventId: string;
  kind: string;
  recurring: boolean;
  name: string;
  metadataHash: string;
};
export type SessionDto = {
  address: Address;
  event: Address;
  issuer: Address;
  sessionId: string;
  startsAt: number;
  place: string;
  metadataHash: string;
  claimStart: number;
  claimEnd: number;
  maxParticipants: number;
  issuedCount: number;
};
export type ReviewDto = {
  address: Address;
  author: Address;
  session: Address;
  event: Address;
  credential: Address;
  contentHash: string;
  rating: number;
  createdAt: number;
};
export type IndexData = {
  issuers: IssuerDto[];
  events: EventDto[];
  sessions: SessionDto[];
  reviews: ReviewDto[];
  fetchedAt: string;
};

type Raw = { address: Address; raw: RawAccount };
export type RawIndex = Record<"issuer" | "event" | "session" | "review", Raw[]>;

/** Decodes every list. An account that is not ours or does not decode is skipped, never fatal. */
export function decodeIndex(raw: RawIndex, now = Date.now()): IndexData {
  const out: IndexData = {
    issuers: [],
    events: [],
    sessions: [],
    reviews: [],
    fetchedAt: new Date(now).toISOString(),
  };
  for (const { address, raw: r } of raw.issuer) {
    const a = tryDecode(r, "issuer");
    if (a)
      out.issuers.push({
        address,
        creator: a.creator,
        authority: a.authority,
        claimSigner: unwrapOption(a.claimSigner),
        name: a.name,
      });
  }
  for (const { address, raw: r } of raw.event) {
    const a = tryDecode(r, "event");
    if (a)
      out.events.push({
        address,
        issuer: a.issuer,
        eventId: a.eventId.toString(),
        kind: EventKind[a.kind] ?? "Unknown",
        recurring: a.recurring,
        name: a.name,
        metadataHash: toHex(new Uint8Array(a.metadataHash)),
      });
  }
  for (const { address, raw: r } of raw.session) {
    const a = tryDecode(r, "session");
    if (a)
      out.sessions.push({
        address,
        event: a.event,
        issuer: a.issuer,
        sessionId: a.sessionId.toString(),
        startsAt: Number(a.startsAt),
        place: a.place,
        metadataHash: toHex(new Uint8Array(a.metadataHash)),
        claimStart: Number(a.claimStart),
        claimEnd: Number(a.claimEnd),
        maxParticipants: a.maxParticipants,
        issuedCount: a.issuedCount,
      });
  }
  for (const { address, raw: r } of raw.review) {
    const a = tryDecode(r, "review");
    if (a)
      out.reviews.push({
        address,
        author: a.author,
        session: a.session,
        event: a.event,
        credential: a.credential,
        contentHash: toHex(new Uint8Array(a.contentHash)),
        rating: a.rating,
        createdAt: Number(a.createdAt),
      });
  }
  return out;
}

async function listByKind(rpc: ServerRpc, kind: AccountKind): Promise<Raw[]> {
  const accounts = await rpc
    .getProgramAccounts(REVIEWS_PROGRAM_ADDRESS, {
      encoding: "base64",
      commitment: "confirmed",
      filters: [
        {
          memcmp: {
            offset: 0n,
            bytes: discriminatorBase58(kind) as never,
            encoding: "base58",
          },
        },
      ],
    })
    .send();
  return accounts.map((a) => ({
    address: a.pubkey,
    raw: { owner: a.account.owner, data: base64Bytes(a.account.data[0]) },
  }));
}

export async function fetchIndex(rpc: ServerRpc): Promise<IndexData> {
  const [issuer, event, session, review] = await Promise.all([
    listByKind(rpc, "issuer"),
    listByKind(rpc, "event"),
    listByKind(rpc, "session"),
    listByKind(rpc, "review"),
  ]);
  return decodeIndex({ issuer, event, session, review });
}

let cache: { at: number; data: Promise<IndexData> } | undefined;

/** The index, at most 10 seconds old. Concurrent callers share one fetch; a failed fetch is not cached. */
export function getIndex(rpc: ServerRpc, now = Date.now()): Promise<IndexData> {
  if (cache && now - cache.at < INDEX_TTL_MS) return cache.data;
  const entry = { at: now, data: fetchIndex(rpc) };
  cache = entry;
  entry.data.catch(() => {
    if (cache === entry) cache = undefined;
  });
  return entry.data;
}
