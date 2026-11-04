// Shared helpers for scripts/issue.ts and scripts/seed-demo.ts.
// Keypairs are loaded from a path given on the command line, never from inside the repo.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import {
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

export function makeClient(url: string, payer: TransactionSigner) {
  return createClient({ url, payer });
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
