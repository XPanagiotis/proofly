// Mobile Wallet Adapter for the web: on Android (Chrome, or the dApp Store's WebView shell) it adds
// one more wallet to the Wallet Standard list that app/lib/wallet/ already reads. It registers
// nothing on desktop, on iOS or inside a wallet's own browser (registerMwa checks the user agent).
// Imported for its side effect by providers.tsx, so the wallet is on the list before the first render.
import { registerMwa } from "@solana-mobile/wallet-standard-mobile";
import { CLUSTER } from "./devnet";

if (typeof window !== "undefined") {
  registerMwa({
    appIdentity: {
      name: "Proofly",
      uri: window.location.origin,
      icon: "icon-192.png", // relative to uri
    },
    chains: [`solana:${CLUSTER}`],
  });
}
