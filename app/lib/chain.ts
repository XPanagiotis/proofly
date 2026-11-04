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
