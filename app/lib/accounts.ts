// Decoding program accounts, shared by the browser (verification, profile) and the server.
// An account counts only if its owner is the reviews program and its discriminator is the expected
// type. Pure: no RPC, no secrets.

import {
  type Address,
  type Decoder,
  type ReadonlyUint8Array,
  getBase58Decoder,
  getBase64Encoder,
} from "@solana/kit";
import {
  CREDENTIAL_DISCRIMINATOR,
  EVENT_DISCRIMINATOR,
  ISSUER_DISCRIMINATOR,
  REVIEWS_PROGRAM_ADDRESS,
  REVIEW_DISCRIMINATOR,
  SESSION_DISCRIMINATOR,
  TOPIC_DISCRIMINATOR,
  getCredentialDecoder,
  getEventDecoder,
  getIssuerDecoder,
  getReviewDecoder,
  getSessionDecoder,
  getTopicDecoder,
} from "../generated/reviews";

const KINDS = {
  issuer: { disc: ISSUER_DISCRIMINATOR, decoder: getIssuerDecoder() },
  event: { disc: EVENT_DISCRIMINATOR, decoder: getEventDecoder() },
  session: { disc: SESSION_DISCRIMINATOR, decoder: getSessionDecoder() },
  review: { disc: REVIEW_DISCRIMINATOR, decoder: getReviewDecoder() },
  credential: {
    disc: CREDENTIAL_DISCRIMINATOR,
    decoder: getCredentialDecoder(),
  },
  topic: { disc: TOPIC_DISCRIMINATOR, decoder: getTopicDecoder() },
};

export type AccountKind = keyof typeof KINDS;
export type AccountData<K extends AccountKind> =
  (typeof KINDS)[K]["decoder"] extends Decoder<infer T> ? T : never;

/** Raw account as returned by the RPC: owner and data bytes, or null if it does not exist. */
export type RawAccount = { owner: Address; data: ReadonlyUint8Array } | null;

function hasPrefix(data: ReadonlyUint8Array, prefix: Uint8Array): boolean {
  if (data.length < prefix.length) return false;
  for (let i = 0; i < prefix.length; i++)
    if (data[i] !== prefix[i]) return false;
  return true;
}

/** The kind of a raw account if it is one of ours, else null. */
export function kindOf(raw: RawAccount): AccountKind | null {
  if (!raw || raw.owner !== REVIEWS_PROGRAM_ADDRESS) return null;
  for (const [k, v] of Object.entries(KINDS))
    if (hasPrefix(raw.data, v.disc)) return k as AccountKind;
  return null;
}

/** Decodes a raw account as `kind`, or returns null (missing, wrong owner, wrong type, bad data). */
export function tryDecode<K extends AccountKind>(
  raw: RawAccount,
  kind: K
): AccountData<K> | null {
  if (kindOf(raw) !== kind) return null;
  try {
    return KINDS[kind].decoder.decode(raw!.data) as AccountData<K>;
  } catch {
    return null;
  }
}

export function base64Bytes(b64: string): ReadonlyUint8Array {
  return getBase64Encoder().encode(b64);
}

/** Discriminator as base58, for a getProgramAccounts memcmp filter at offset 0. */
export function discriminatorBase58(kind: AccountKind): string {
  return getBase58Decoder().decode(KINDS[kind].disc);
}
