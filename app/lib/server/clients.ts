// The only server module that combines secrets with the Next runtime, so the only one marked
// `server-only` (with the route handlers). Importing it from a client component fails the build.
// Tests, scripts and check-db.ts must not import it: `server-only` throws outside Next.
import "server-only";
import { serverEnv } from "./env";
import { createServerRpc, type ServerRpc } from "./rpc";
import { createSupabaseAdmin } from "./supabase";
import type { SupabaseClient } from "@supabase/supabase-js";
import { type KeyPairSigner, createKeyPairSignerFromBytes } from "@solana/kit";

let supabase: SupabaseClient | undefined;
let rpc: ServerRpc | undefined;

/** Lazy: env is read on first use, so a missing secret fails the request, not the build. */
export function getSupabase(): SupabaseClient {
  supabase ??= createSupabaseAdmin(
    serverEnv("SUPABASE_URL"),
    serverEnv("SUPABASE_SECRET_KEY")
  );
  return supabase;
}

export function getRpc(): ServerRpc {
  rpc ??= createServerRpc(serverEnv("RPC_URL"));
  return rpc;
}

let claimSigner: Promise<KeyPairSigner> | undefined;

/** The claim signer from CLAIM_SIGNER_KEYPAIR (JSON array of 64 bytes). Errors never include the value. */
export function getClaimSigner(): Promise<KeyPairSigner> {
  claimSigner ??= (async () => {
    let bytes: Uint8Array;
    try {
      const arr = JSON.parse(serverEnv("CLAIM_SIGNER_KEYPAIR")) as unknown;
      if (!Array.isArray(arr) || arr.length !== 64) throw new Error();
      bytes = Uint8Array.from(arr as number[]);
    } catch {
      throw new Error("CLAIM_SIGNER_KEYPAIR is not a JSON array of 64 bytes");
    }
    return createKeyPairSignerFromBytes(bytes);
  })();
  claimSigner.catch(() => (claimSigner = undefined));
  return claimSigner;
}
