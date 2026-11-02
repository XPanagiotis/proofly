// Shared helpers for scripts/issue.ts and scripts/seed-demo.ts.
// Keypairs are loaded from a path given on the command line, never from inside the repo.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import {
  AccountRole,
  type Address,
  type Instruction,
  type KeyPairSigner,
  type TransactionSigner,
  createKeyPairSignerFromBytes,
  getStructEncoder,
  getU32Encoder,
  getU64Encoder,
} from "@solana/kit";
import { createClient } from "@solana/kit-client-rpc";

export const DEFAULT_RPC_URL = "https://api.devnet.solana.com";
export const TOP_UP_LAMPORTS = 10_000_000n; // 0.01 SOL
const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const SYSTEM_PROGRAM = "11111111111111111111111111111111" as Address;

/** Hide query values (e.g. Helius `api-key`) and credentials before printing. */
export function maskUrl(raw: string): string {
  try {
    const url = new URL(raw);
    url.username = url.password = "";
    for (const key of [...url.searchParams.keys()])
      url.searchParams.set(key, "***");
    return url.toString();
  } catch {
    return "(unparseable URL)";
  }
}

/** RPC_URL or the public devnet endpoint. Prints it (masked) and refuses anything that is not devnet. */
export function devnetRpcUrl(): string {
  const url = process.env.RPC_URL || DEFAULT_RPC_URL;
  console.log(`RPC: ${maskUrl(url)}`);
  // Check the hostname only, so "?cluster=devnet" on a mainnet URL cannot pass.
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {}
  if (!host.includes("devnet")) {
    throw new Error('RPC_URL host does not contain "devnet". Refusing to run.');
  }
  return url;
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

/** System Program transfer (instruction index 2), encoded by hand to avoid an extra dependency. */
export function transferSol(
  from: TransactionSigner,
  to: Address,
  lamports: bigint
): Instruction {
  const data = getStructEncoder([
    ["index", getU32Encoder()],
    ["lamports", getU64Encoder()],
  ]).encode({ index: 2, lamports });
  return {
    programAddress: SYSTEM_PROGRAM,
    accounts: [
      {
        address: from.address,
        role: AccountRole.WRITABLE_SIGNER,
        signer: from,
      },
      { address: to, role: AccountRole.WRITABLE },
    ],
    data,
  } as Instruction;
}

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
