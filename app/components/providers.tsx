"use client";

import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import { PropsWithChildren } from "react";
import { ClusterProvider } from "./cluster-context";
import { WalletProvider } from "../lib/wallet/context";
import { SolanaClientProvider } from "../lib/solana-client-context";
import { OutboxRunner } from "../lib/client/outbox";
import { PhotoOutboxRunner } from "../lib/client/photo-outbox";

export function Providers({ children }: PropsWithChildren) {
  return (
    <ThemeProvider attribute="class" forcedTheme="dark">
      <ClusterProvider>
        <SolanaClientProvider>
          <WalletProvider>{children}</WalletProvider>
          <OutboxRunner />
          <PhotoOutboxRunner />
        </SolanaClientProvider>
        <Toaster position="bottom-center" richColors />
      </ClusterProvider>
    </ThemeProvider>
  );
}
