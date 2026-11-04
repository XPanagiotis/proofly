import { createEmptyClient } from "@solana/kit";
import { rpc, rpcAirdrop } from "@solana/kit-plugin-rpc";
import {
  CLUSTER,
  PUBLIC_DEVNET_RPC_URL,
  assertDevnetUrl,
  toWsUrl,
} from "./devnet";

// Browser RPC. Proofly runs on devnet only: the program exists nowhere else.
export type ClusterMoniker = typeof CLUSTER;

// NEXT_PUBLIC_* values are inlined at build time, so they must be read with direct property access.
const configuredCluster = process.env.NEXT_PUBLIC_CLUSTER || CLUSTER;
if (configuredCluster !== CLUSTER) {
  throw new Error(`NEXT_PUBLIC_CLUSTER must be "devnet".`);
}

const RPC_URL = assertDevnetUrl(
  process.env.NEXT_PUBLIC_RPC_URL || PUBLIC_DEVNET_RPC_URL,
  "NEXT_PUBLIC_RPC_URL"
);
const WS_URL = toWsUrl(RPC_URL);

export function getClusterUrl() {
  return RPC_URL;
}

export function getClusterWsConfig() {
  return { url: WS_URL };
}

export function createSolanaClient() {
  return createEmptyClient()
    .use(rpc(RPC_URL, { url: WS_URL }))
    .use(rpcAirdrop());
}

export type SolanaClient = ReturnType<typeof createSolanaClient>;
