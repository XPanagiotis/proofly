// Server RPC factory. Same rule as the scripts: the hostname must contain "devnet".
// The URL (Helius, with api-key) is never logged; assertDevnetUrl's error does not include it.
import { createSolanaRpc } from "@solana/kit";
import { assertDevnetUrl } from "../devnet";

export function createServerRpc(url: string) {
  return createSolanaRpc(assertDevnetUrl(url, "RPC_URL"));
}

export type ServerRpc = ReturnType<typeof createServerRpc>;
