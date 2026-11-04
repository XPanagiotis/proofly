// Reading program accounts on the server. Every route that reads an account by address (meta,
// reviews, qr, claim) goes through readAccount: the owner must be the reviews program and the
// discriminator must be the expected type, otherwise 404. Reads are fresh, commitment "confirmed".
// Decoding lives in ../accounts.ts (shared with the browser). No `server-only` (pure: the RPC is passed in).

import { type Address, isAddress } from "@solana/kit";
import {
  type AccountData,
  type AccountKind,
  type RawAccount,
  base64Bytes,
  kindOf,
  tryDecode,
} from "../accounts";
import { HttpError } from "./http";
import type { ServerRpc } from "./rpc";

export {
  type AccountData,
  type AccountKind,
  type RawAccount,
  base64Bytes,
  discriminatorBase58,
  kindOf,
  tryDecode,
} from "../accounts";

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
