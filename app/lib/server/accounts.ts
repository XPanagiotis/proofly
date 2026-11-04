// Reading program accounts on the server. Every route that reads an account by address (meta,
// reviews, qr, claim) goes through readAccount: the owner must be the reviews program and the
// discriminator must be the expected type, otherwise 404. Reads are fresh, commitment "confirmed".
// No `server-only` (pure: the RPC is passed in).

import {
  type Address,
  type Decoder,
  type ReadonlyUint8Array,
  getBase58Decoder,
  getBase64Encoder,
  isAddress,
} from "@solana/kit";
import {
  CREDENTIAL_DISCRIMINATOR,
  EVENT_DISCRIMINATOR,
  ISSUER_DISCRIMINATOR,
  REVIEWS_PROGRAM_ADDRESS,
  REVIEW_DISCRIMINATOR,
  SESSION_DISCRIMINATOR,
  getCredentialDecoder,
  getEventDecoder,
  getIssuerDecoder,
  getReviewDecoder,
  getSessionDecoder,
} from "../../generated/reviews";
import { HttpError } from "./http";
import type { ServerRpc } from "./rpc";

const KINDS = {
  issuer: { disc: ISSUER_DISCRIMINATOR, decoder: getIssuerDecoder() },
  event: { disc: EVENT_DISCRIMINATOR, decoder: getEventDecoder() },
  session: { disc: SESSION_DISCRIMINATOR, decoder: getSessionDecoder() },
  review: { disc: REVIEW_DISCRIMINATOR, decoder: getReviewDecoder() },
  credential: {
    disc: CREDENTIAL_DISCRIMINATOR,
    decoder: getCredentialDecoder(),
  },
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

export async function fetchRaw(
  rpc: ServerRpc,
  addr: Address
): Promise<RawAccount> {
  const { value } = await rpc
    .getAccountInfo(addr, { encoding: "base64", commitment: "confirmed" })
    .send();
  return value
    ? { owner: value.owner, data: base64Bytes(value.data[0]) }
    : null;
}

export function parseAddress(raw: string): Address {
  if (!isAddress(raw)) throw new HttpError(404, "Not a valid address");
  return raw;
}

/** One of `kinds` at `addr`, decoded, or 404. */
export async function readAnyAccount<K extends AccountKind>(
  rpc: ServerRpc,
  addr: string,
  kinds: readonly K[]
): Promise<
  { [P in K]: { kind: P; address: Address; data: AccountData<P> } }[K]
> {
  const address = parseAddress(addr);
  const raw = await fetchRaw(rpc, address);
  const kind = kindOf(raw);
  if (kind && (kinds as readonly string[]).includes(kind)) {
    const data = tryDecode(raw, kind as K);
    if (data) return { kind, address, data } as never;
  }
  throw new HttpError(404, `No ${kinds.join(" or ")} account at this address`);
}

/** The account at `addr` decoded as `kind`, or 404. */
export async function readAccount<K extends AccountKind>(
  rpc: ServerRpc,
  addr: string,
  kind: K
): Promise<AccountData<K>> {
  return (await readAnyAccount(rpc, addr, [kind])).data as AccountData<K>;
}

/** Discriminator as base58, for a getProgramAccounts memcmp filter at offset 0. */
export function discriminatorBase58(kind: AccountKind): string {
  return getBase58Decoder().decode(KINDS[kind].disc);
}
