// The only server module that combines secrets with the Next runtime, so the only one marked
// `server-only` (with the route handlers). Importing it from a client component fails the build.
// Tests, scripts and check-db.ts must not import it: `server-only` throws outside Next.
import "server-only";
import { serverEnv } from "./env";
import { createServerRpc, type ServerRpc } from "./rpc";
import { createSupabaseAdmin } from "./supabase";
import type { SupabaseClient } from "@supabase/supabase-js";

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
