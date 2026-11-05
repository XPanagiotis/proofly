// Data of /api/index: issuers, events, sessions, reviews, topics and expertise credentials from the
// chain, decoded to JSON (docs/spec.md, "Off-chain server"). One getProgramAccounts per type,
// filtered by discriminator, cached 10 seconds per instance, so lists stay under Helius' 5
// getProgramAccounts per second: four at once, then a fifth for the expertise credentials
// (discriminator @0 + kind @104 = Expertise), then one getMultipleAccounts for their topics.
// The expertise badges of the review cards come from here, never from one RPC read per review.
// Verification in the browser reads the RPC directly, never this cache. No `server-only` (pure).

import { type Address, getBase58Decoder, unwrapOption } from "@solana/kit";
import {
  CredentialKind,
  EventKind,
  REVIEWS_PROGRAM_ADDRESS,
} from "../../generated/reviews";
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
export type TopicDto = {
  address: Address;
  issuer: Address;
  topicId: string;
  name: string;
};
/** An Expertise credential (F08). Revoked ones are listed too; the badges leave them out. */
export type ExpertiseDto = {
  address: Address;
  issuer: Address;
  topic: Address;
  holder: Address;
  level: number;
  issuedAt: number;
  revoked: boolean;
  revokedAt: number;
};
export type IndexData = {
  issuers: IssuerDto[];
  events: EventDto[];
  sessions: SessionDto[];
  reviews: ReviewDto[];
  /** Absent in responses from before 3ε. */
  topics?: TopicDto[];
  expertise?: ExpertiseDto[];
  fetchedAt: string;
};

type Raw = { address: Address; raw: RawAccount };
export type RawIndex = Record<"issuer" | "event" | "session" | "review", Raw[]> &
  Partial<Record<"topic" | "expertise", Raw[]>>;

/** Decodes every list. An account that is not ours or does not decode is skipped, never fatal. */
export function decodeIndex(raw: RawIndex, now = Date.now()): IndexData {
  const out: IndexData = {
    issuers: [],
    events: [],
    sessions: [],
    reviews: [],
    topics: [],
    expertise: [],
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
  const topics = new Map<Address, TopicDto>();
  for (const { address, raw: r } of raw.topic ?? []) {
    const a = tryDecode(r, "topic");
    if (a)
      topics.set(address, {
        address,
        issuer: a.issuer,
        topicId: a.topicId.toString(),
        name: a.name,
      });
  }
  out.topics = [...topics.values()];
  for (const { address, raw: r } of raw.expertise ?? []) {
    const a = tryDecode(r, "credential");
    // Only Expertise, and only with a topic of the same issuer (the program enforces both).
    if (!a || a.kind !== CredentialKind.Expertise) continue;
    if (topics.get(a.scope)?.issuer !== a.issuer) continue;
    out.expertise!.push({
      address,
      issuer: a.issuer,
      topic: a.scope,
      holder: a.holder,
      level: a.level,
      issuedAt: Number(a.issuedAt),
      revoked: a.revoked,
      revokedAt: Number(a.revokedAt),
    });
  }
  return out;
}

/** Credential.kind is the byte after holder: 8 + 32 (issuer) + 32 (scope) + 32 (holder). */
export const CREDENTIAL_KIND_OFFSET = 104n;

async function listByKind(
  rpc: ServerRpc,
  kind: AccountKind,
  extra?: { offset: bigint; bytes: string }
): Promise<Raw[]> {
  const memcmp = (offset: bigint, bytes: string) => ({
    memcmp: { offset, bytes: bytes as never, encoding: "base58" as const },
  });
  const accounts = await rpc
    .getProgramAccounts(REVIEWS_PROGRAM_ADDRESS, {
      encoding: "base64",
      commitment: "confirmed",
      filters: [
        memcmp(0n, discriminatorBase58(kind)),
        ...(extra ? [memcmp(extra.offset, extra.bytes)] : []),
      ],
    })
    .send();
  return accounts.map((a) => ({
    address: a.pubkey,
    raw: { owner: a.account.owner, data: base64Bytes(a.account.data[0]) },
  }));
}

/** getMultipleAccounts takes at most 100 addresses per call. */
async function fetchMany(rpc: ServerRpc, addresses: Address[]): Promise<Raw[]> {
  const out: Raw[] = [];
  for (let i = 0; i < addresses.length; i += 100) {
    const chunk = addresses.slice(i, i + 100);
    const { value } = await rpc
      .getMultipleAccounts(chunk, { encoding: "base64", commitment: "confirmed" })
      .send();
    value.forEach((a, j) =>
      out.push({
        address: chunk[j],
        raw: a ? { owner: a.owner, data: base64Bytes(a.data[0]) } : null,
      })
    );
  }
  return out;
}

export async function fetchIndex(rpc: ServerRpc): Promise<IndexData> {
  const [issuer, event, session, review] = await Promise.all([
    listByKind(rpc, "issuer"),
    listByKind(rpc, "event"),
    listByKind(rpc, "session"),
    listByKind(rpc, "review"),
  ]);
  // After the first four, so at most four getProgramAccounts run at once.
  const expertise = await listByKind(rpc, "credential", {
    offset: CREDENTIAL_KIND_OFFSET,
    bytes: getBase58Decoder().decode(Uint8Array.of(CredentialKind.Expertise)),
  });
  const scopes = new Set<Address>();
  for (const { raw } of expertise) {
    const c = tryDecode(raw, "credential");
    if (c) scopes.add(c.scope);
  }
  const topic = await fetchMany(rpc, [...scopes]);
  return decodeIndex({ issuer, event, session, review, topic, expertise });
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
