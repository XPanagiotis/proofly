// Devnet-only guards shared by the browser, the server (route handlers) and the scripts.
// Pure module: no secrets, no `server-only`, no Node-only imports, so `npm test` and tsx can load it.

export const CLUSTER = "devnet" as const;
export const PUBLIC_DEVNET_RPC_URL = "https://api.devnet.solana.com";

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

/** True only if the URL's hostname contains "devnet". "?cluster=devnet" on a mainnet host does not pass. */
export function isDevnetUrl(raw: string): boolean {
  try {
    return new URL(raw).hostname.includes("devnet");
  } catch {
    return false;
  }
}

/** Returns the URL unchanged, or throws. The error never contains the URL, which may hold an api-key. */
export function assertDevnetUrl(raw: string, name = "RPC_URL"): string {
  if (!isDevnetUrl(raw)) {
    throw new Error(`${name} host does not contain "devnet". Refusing to run.`);
  }
  return raw;
}

/** WebSocket URL for an HTTP(S) RPC URL: https → wss, http → ws. Path and query are kept. */
export function toWsUrl(httpUrl: string): string {
  const url = new URL(httpUrl);
  url.protocol = url.protocol === "http:" ? "ws:" : "wss:";
  return url.toString();
}
