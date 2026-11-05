// Direct RPC reads from the browser: never the /api/index cache (docs/spec.md, "Μη λειτουργικές
// απαιτήσεις"). Used by verification, the profile and the "Write a review" gate.
// Every account goes through tryDecode: owner = reviews program and the right discriminator.

import {
  type Address,
  type GetAccountInfoApi,
  type GetMultipleAccountsApi,
  type GetProgramAccountsApi,
  type Rpc,
} from "@solana/kit";
import {
  REVIEWS_PROGRAM_ADDRESS,
  findCredentialPda,
} from "../generated/reviews";
import {
  type AccountData,
  type AccountKind,
  type RawAccount,
  base64Bytes,
  discriminatorBase58,
  tryDecode,
} from "./accounts";

export type ChainRpc = Rpc<
  GetAccountInfoApi & GetMultipleAccountsApi & GetProgramAccountsApi
>;

/** Byte offset of Credential.holder (spec: "Credential issuer @8, scope @40, holder @72"). */
export const CREDENTIAL_HOLDER_OFFSET = 72n;
/** Spec memcmp offsets used by the issuer dashboard. */
export const EVENT_ISSUER_OFFSET = 8n;
export const SESSION_ISSUER_OFFSET = 40n;
export const CREDENTIAL_SCOPE_OFFSET = 40n;
/** Credential.issuer (spec: "Credential issuer @8"); the issuer page reads every credential with it. */
export const CREDENTIAL_ISSUER_OFFSET = 8n;

export async function fetchRawMany(
  rpc: ChainRpc,
  addresses: Address[]
): Promise<RawAccount[]> {
  if (!addresses.length) return [];
  const { value } = await rpc
    .getMultipleAccounts(addresses, {
      encoding: "base64",
      commitment: "confirmed",
    })
    .send();
  return value.map((a) =>
    a ? { owner: a.owner, data: base64Bytes(a.data[0]) } : null
  );
}

export async function readDecoded<K extends AccountKind>(
  rpc: ChainRpc,
  address: Address,
  kind: K
): Promise<AccountData<K> | null> {
  const [raw] = await fetchRawMany(rpc, [address]);
  return tryDecode(raw ?? null, kind);
}

export type CredentialAccount = AccountData<"credential"> & {
  address: Address;
};

/** This wallet's participation credential for each session, at the PDA ["credential", session, holder, 0]. */
export async function participationCredentials(
  rpc: ChainRpc,
  holder: Address,
  sessions: Address[]
): Promise<Map<Address, CredentialAccount>> {
  const pdas = await Promise.all(
    sessions.map(
      async (session) => (await findCredentialPda({ session, holder }))[0]
    )
  );
  const raws = await fetchRawMany(rpc, pdas);
  const out = new Map<Address, CredentialAccount>();
  raws.forEach((raw, i) => {
    const c = tryDecode(raw, "credential");
    if (c && c.holder === holder && c.scope === sessions[i])
      out.set(sessions[i], { ...c, address: pdas[i] });
  });
  return out;
}

/** Every credential held by `holder` (getProgramAccounts + memcmp holder @72). */
export async function credentialsOf(
  rpc: ChainRpc,
  holder: Address
): Promise<CredentialAccount[]> {
  const accounts = await rpc
    .getProgramAccounts(REVIEWS_PROGRAM_ADDRESS, {
      encoding: "base64",
      commitment: "confirmed",
      filters: [
        {
          memcmp: {
            offset: 0n,
            bytes: discriminatorBase58("credential") as never,
            encoding: "base58",
          },
        },
        {
          memcmp: {
            offset: CREDENTIAL_HOLDER_OFFSET,
            bytes: holder as never,
            encoding: "base58",
          },
        },
      ],
    })
    .send();
  const out: CredentialAccount[] = [];
  for (const a of accounts) {
    const c = tryDecode(
      { owner: a.account.owner, data: base64Bytes(a.account.data[0]) },
      "credential"
    );
    if (c && c.holder === holder) out.push({ ...c, address: a.pubkey });
  }
  return out;
}

/** Credentials at these addresses (getMultipleAccounts, 100 per call). Missing or foreign ones are left out. */
export async function credentialsAt(
  rpc: ChainRpc,
  addresses: Address[]
): Promise<Map<Address, CredentialAccount>> {
  const unique = [...new Set(addresses)];
  const out = new Map<Address, CredentialAccount>();
  for (let i = 0; i < unique.length; i += 100) {
    const chunk = unique.slice(i, i + 100);
    const raws = await fetchRawMany(rpc, chunk);
    raws.forEach((raw, j) => {
      const c = tryDecode(raw, "credential");
      if (c) out.set(chunk[j], { ...c, address: chunk[j] });
    });
  }
  return out;
}

/**
 * The Review accounts at these addresses and the credential each one points to on-chain, for the
 * cyan chips of the review cards: getMultipleAccounts, 100 per call, reviews first, then their
 * credentials. A missing or foreign review is left out of `reviews`.
 */
export async function reviewsWithCredentials(
  rpc: ChainRpc,
  addresses: Address[]
): Promise<{
  reviews: Map<Address, AccountData<"review">>;
  credentials: Map<Address, CredentialAccount>;
}> {
  const unique = [...new Set(addresses)];
  const reviews = new Map<Address, AccountData<"review">>();
  for (let i = 0; i < unique.length; i += 100) {
    const chunk = unique.slice(i, i + 100);
    const raws = await fetchRawMany(rpc, chunk);
    raws.forEach((raw, j) => {
      const r = tryDecode(raw, "review");
      if (r) reviews.set(chunk[j], r);
    });
  }
  const credentials = await credentialsAt(
    rpc,
    [...reviews.values()].map((r) => r.credential)
  );
  return { reviews, credentials };
}

/**
 * Every account of `kind` with `address` at byte `offset` (getProgramAccounts + memcmp on the
 * discriminator and the field). Decoded with owner and discriminator checks; foreign ones skipped.
 */
export async function programAccountsWith<K extends AccountKind>(
  rpc: ChainRpc,
  kind: K,
  offset: bigint,
  address: Address
): Promise<(AccountData<K> & { address: Address })[]> {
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
        { memcmp: { offset, bytes: address as never, encoding: "base58" } },
      ],
    })
    .send();
  const out: (AccountData<K> & { address: Address })[] = [];
  for (const a of accounts) {
    const d = tryDecode(
      { owner: a.account.owner, data: base64Bytes(a.account.data[0]) },
      kind
    );
    if (d) out.push({ ...d, address: a.pubkey });
  }
  return out;
}

/** An issuer's events and sessions, fresh from the RPC (the dashboard must see what it just created). */
export async function issuerCatalog(rpc: ChainRpc, issuer: Address) {
  const [events, sessions] = await Promise.all([
    programAccountsWith(rpc, "event", EVENT_ISSUER_OFFSET, issuer),
    programAccountsWith(rpc, "session", SESSION_ISSUER_OFFSET, issuer),
  ]);
  return {
    events: events.filter((e) => e.issuer === issuer),
    sessions: sessions.filter((s) => s.issuer === issuer),
  };
}

/** The credentials issued for a session (memcmp scope @40). */
export async function sessionCredentials(
  rpc: ChainRpc,
  session: Address
): Promise<CredentialAccount[]> {
  const list = await programAccountsWith(
    rpc,
    "credential",
    CREDENTIAL_SCOPE_OFFSET,
    session
  );
  return list.filter((c) => c.scope === session);
}

/**
 * Every credential an issuer issued, revoked ones included (memcmp issuer @8). For the issuer page:
 * issued, revoked and revoked after a review. Event.issuer is @8 too, so the discriminator filter
 * and the decode keep Events out.
 */
export async function issuerCredentials(
  rpc: ChainRpc,
  issuer: Address
): Promise<CredentialAccount[]> {
  const list = await programAccountsWith(
    rpc,
    "credential",
    CREDENTIAL_ISSUER_OFFSET,
    issuer
  );
  return list.filter((c) => c.issuer === issuer);
}
