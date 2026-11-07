"use client";

import { ThemeProvider, useTheme } from "next-themes";
import { Toaster } from "sonner";
import { PropsWithChildren } from "react";
import { ClusterProvider } from "./cluster-context";
import "../lib/mwa-register";
import { WalletProvider } from "../lib/wallet/context";
import { SolanaClientProvider } from "../lib/solana-client-context";
import { OutboxRunner } from "../lib/client/outbox";
import { PhotoOutboxRunner } from "../lib/client/photo-outbox";

function ThemedToaster() {
  const { resolvedTheme } = useTheme();
  return (
    <Toaster
      position="bottom-center"
      richColors
      theme={resolvedTheme === "light" ? "light" : "dark"}
    />
  );
}

export function Providers({ children }: PropsWithChildren) {
  // Dark by default (docs/brand.md). next-themes keeps the choice in localStorage and sets the
  // class on <html> from an inline script before the first paint, so no flash of the wrong theme.
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem={false}
      disableTransitionOnChange
      storageKey="proofly-theme"
    >
      <ClusterProvider>
        <SolanaClientProvider>
          <WalletProvider>{children}</WalletProvider>
          <OutboxRunner />
          <PhotoOutboxRunner />
        </SolanaClientProvider>
        <ThemedToaster />
      </ClusterProvider>
    </ThemeProvider>
  );
}
