// Logic of /api/meta/:account: descriptions of events and sessions (docs/spec.md, "Off-chain server").
// The server keeps a description only if metadataHash(description) equals the account's on-chain
// metadata_hash, and only from the issuer's authority. Photos come in Phase 3. No `server-only`.

import type { Address } from "@solana/kit";
import { metadataHash, toHex } from "../hash";
import { HttpError } from "./http";

export const MAX_DESCRIPTION_CHARS = 2000;

export type MetaRow = {
  account: string;
  kind: "event" | "session";
  description: string;
  status: "active" | "removed";
  removed_reason: string | null;
};

export type MetaStore = {
  get(account: string): Promise<MetaRow | null>;
  /** Inserts the row; does nothing if a row for the account already exists. */
  insertIfAbsent(
    row: Pick<MetaRow, "account" | "kind" | "description">
  ): Promise<void>;
};

/** What the route reads from the chain for an event or session (fresh, owner + type checked). */
export type MetaTarget = {
  account: Address;
  kind: "event" | "session";
  metadataHash: string; // hex
  authority: Address; // of the issuer that owns the event/session
};

export function charCount(text: string): number {
  return [...text.normalize("NFC")].length;
}

export async function postMeta(
  input: { target: MetaTarget; wallet: Address; description: string },
  store: MetaStore
): Promise<{ account: string; status: string; created: boolean }> {
  const { target, wallet, description } = input;
  if (wallet !== target.authority)
    throw new HttpError(
      403,
      "Only the issuer's authority can set this description"
    );
  if (charCount(description) > MAX_DESCRIPTION_CHARS)
    throw new HttpError(
      400,
      `Description is longer than ${MAX_DESCRIPTION_CHARS} characters`
    );
  if (toHex(await metadataHash(description)) !== target.metadataHash)
    throw new HttpError(
      422,
      "Description does not match the on-chain metadata_hash"
    );

  // metadata_hash never changes on-chain, so an existing row already holds this content.
  // Leave it as it is (idempotent; a moderator's removal stays removed).
  const existing = await store.get(target.account);
  if (existing)
    return { account: target.account, status: existing.status, created: false };
  await store.insertIfAbsent({
    account: target.account,
    kind: target.kind,
    description,
  });
  return { account: target.account, status: "active", created: true };
}

/** metadataHash("") in hex: the on-chain hash of an empty description (no text, no photos). */
let emptyHashHex: Promise<string> | undefined;
export function emptyMetadataHashHex(): Promise<string> {
  emptyHashHex ??= metadataHash("").then(toHex);
  return emptyHashHex;
}

/**
 * Public view of a row: no description once removed. With no row, an on-chain metadata_hash
 * equal to metadataHash("") means the description is empty on purpose: active and "", with no
 * row in the database. Any other hash with no row is "missing" (never uploaded).
 */
export async function metaView(
  account: string,
  kind: string,
  row: MetaRow | null,
  onChainHashHex: string
) {
  if (!row) {
    const empty = onChainHashHex === (await emptyMetadataHashHex());
    return {
      account,
      kind,
      status: empty ? ("active" as const) : ("missing" as const),
      description: empty ? "" : null,
      removedReason: null,
    };
  }
  return {
    account,
    kind,
    status: row.status,
    description: row.status === "active" ? row.description : null,
    removedReason: row.status === "removed" ? row.removed_reason : null,
  };
}
