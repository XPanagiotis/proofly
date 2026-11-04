"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { ClusterMoniker } from "../lib/solana-client";
import { CLUSTER } from "../lib/devnet";
import { getExplorerUrl } from "../lib/explorer";

// Fixed to devnet. The context stays so existing components keep one source for the cluster.
type ClusterContextValue = {
  cluster: ClusterMoniker;
  getExplorerUrl: (path: string) => string;
};

const VALUE: ClusterContextValue = { cluster: CLUSTER, getExplorerUrl };

const ClusterContext = createContext<ClusterContextValue | null>(null);

export function ClusterProvider({ children }: { children: ReactNode }) {
  return (
    <ClusterContext.Provider value={VALUE}>{children}</ClusterContext.Provider>
  );
}

export function useCluster() {
  const ctx = useContext(ClusterContext);
  if (!ctx) throw new Error("useCluster must be used within ClusterProvider");
  return ctx;
}
