// Server environment variables, read lazily: each one is checked only when asked for, never at import.
// So `next build` passes while secrets of later steps are still missing, and tests and scripts can
// import this file. No `server-only` here (see app/lib/server/clients.ts). Non-NEXT_PUBLIC_ variables
// are never inlined into the browser bundle by Next.

export type ServerEnvName =
  | "RPC_URL"
  | "SUPABASE_URL"
  | "SUPABASE_SECRET_KEY"
  | "ADMIN_TOKEN"
  | "QR_SECRET"
  | "AUTH_SECRET"
  | "CLAIM_SIGNER_KEYPAIR";

/** The value of `name`, or an error that names the variable (never its value). */
export function serverEnv(name: ServerEnvName): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}
