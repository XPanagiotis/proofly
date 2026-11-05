// Shared helpers for scripts/issue.ts and scripts/seed-demo.ts.
// Keypairs are loaded from a path given on the command line, never from inside the repo.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import {
  getBase58Decoder,
  signBytes,
  type Instruction,
  type KeyPairSigner,
  type TransactionSigner,
  createKeyPairSignerFromBytes,
} from "@solana/kit";
import { createClient } from "@solana/kit-client-rpc";
import {
  PUBLIC_DEVNET_RPC_URL,
  assertDevnetUrl,
  maskUrl,
} from "../app/lib/devnet";

import { buildSiwsMessage, newSiwsFields } from "../app/lib/siws";

export { TOP_UP_LAMPORTS, transferSol } from "../app/lib/solana/transfer";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");

/** RPC_URL or the public devnet endpoint. Prints it (masked) and refuses anything that is not devnet. */
export function devnetRpcUrl(): string {
  const url = process.env.RPC_URL || PUBLIC_DEVNET_RPC_URL;
  console.log(`RPC: ${maskUrl(url)}`);
  return assertDevnetUrl(url);
}

/** Load a Solana CLI keypair file (JSON array of 64 bytes). The path must be outside the repo. */
export async function loadKeypair(file: string): Promise<KeyPairSigner> {
  const resolved = path.resolve(file.replace(/^~(?=$|\/)/, homedir()));
  const rel = path.relative(REPO_ROOT, resolved);
  if (!rel.startsWith("..") && !path.isAbsolute(rel)) {
    throw new Error("The keypair must live outside the repo.");
  }
  const bytes = Uint8Array.from(
    JSON.parse(readFileSync(resolved, "utf8")) as number[]
  );
  return createKeyPairSignerFromBytes(bytes);
}

/**
 * skipPreflight: no simulation filters the transaction before it is sent, so a rule the program
 * rejects fails on-chain (a failed transaction, fee paid) instead of in the simulation. kit still
 * simulates to estimate compute units, but tolerates that failure when skipPreflight is on.
 */
export function makeClient(
  url: string,
  payer: TransactionSigner,
  opts: { skipPreflight?: boolean } = {}
) {
  return createClient({ url, payer, skipPreflight: opts.skipPreflight });
}
export type ScriptClient = ReturnType<typeof makeClient>;

/** Send instructions in one transaction and return its signature. */
export async function send(
  client: ScriptClient,
  instructions: Instruction[]
): Promise<string> {
  const result = await client.sendTransaction(instructions);
  return result.context.signature;
}

export const explorerTx = (sig: string) =>
  `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
export const explorerAddress = (addr: string) =>
  `https://explorer.solana.com/address/${addr}?cluster=devnet`;

export function fail(message: string): never {
  console.error(`Error: ${message}`);
  process.exit(1);
}

/**
 * Sign In With Solana against the real app with a keypair: GET /api/auth (nonce) → sign the shared
 * message → POST /api/auth. Returns the Cookie header value ("proofly_auth=…") for later requests.
 */
export async function siwsLogin(
  appUrl: string,
  signer: KeyPairSigner
): Promise<string> {
  const origin = new URL(appUrl).origin;
  const nonceRes = await fetch(`${origin}/api/auth`, { cache: "no-store" });
  if (!nonceRes.ok)
    throw new Error(
      `GET /api/auth: ${nonceRes.status} ${await nonceRes.text()}`
    );
  const { nonce } = (await nonceRes.json()) as { nonce: string };
  const message = buildSiwsMessage(
    newSiwsFields(origin, signer.address, nonce)
  );
  const sig = await signBytes(
    signer.keyPair.privateKey,
    new TextEncoder().encode(message)
  );
  const res = await fetch(`${origin}/api/auth`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message,
      signature: getBase58Decoder().decode(sig),
    }),
  });
  if (!res.ok)
    throw new Error(`POST /api/auth: ${res.status} ${await res.text()}`);
  const cookie = res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .find((c) => c.startsWith("proofly_auth="));
  if (!cookie) throw new Error("POST /api/auth set no proofly_auth cookie");
  return cookie;
}
