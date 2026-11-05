// What to show when the wallet refuses to sign the SIWS message. Pure, no React; outside
// app/lib/wallet/ (the template's layer stays as it is).
//
// Phantom validates a recognized SIWS message before its prompt and rejects it with JSON-RPC code
// -32000 ("Invalid input") when a field does not match the wallet, e.g. our `Chain ID: devnet` while
// the wallet is on mainnet. There is no code for the chain alone: -32000 also covers a domain or URI
// mismatch (ours always match: they come from window.location). So the rule is
//   - the text names the chain ID ("chain id", "chainId", "chain_id"), with or without a code, or
//   - code -32000 and the text names a chain or network (chain, network, cluster, devnet, mainnet, testnet).
// The error, its `cause` and a nested `error` (as some wallets wrap it) are all checked.
// Anything else: the wallet's own text, unchanged.

export const NOT_ON_DEVNET =
  "Your wallet is not on Solana Devnet. In Phantom, open Settings → Developer Settings, turn on Testnet Mode and choose Solana Devnet (not Testnet). Then sign in again.";

const CHAIN_ID = /\bchain[\s_-]?id\b/i;
const NETWORK_WORD = /\b(chain|network|cluster|devnet|mainnet|testnet)\b/i;
const INVALID_INPUT = -32000;

type Node = { message: string; code: unknown };

function nodes(e: unknown): Node[] {
  const out: Node[] = [];
  let cur: unknown = e;
  for (let depth = 0; depth < 4 && cur != null; depth++) {
    if (typeof cur === "string") {
      out.push({ message: cur, code: undefined });
      break;
    }
    if (typeof cur !== "object") break;
    const o = cur as { message?: unknown; code?: unknown; cause?: unknown; error?: unknown };
    out.push({
      message: typeof o.message === "string" ? o.message : "",
      code: o.code,
    });
    cur = o.cause ?? o.error;
  }
  return out;
}

export function isWrongChainError(e: unknown): boolean {
  return nodes(e).some(
    (n) =>
      CHAIN_ID.test(n.message) ||
      (Number(n.code) === INVALID_INPUT && NETWORK_WORD.test(n.message))
  );
}

/** The text for a failed sign-in: the Devnet instructions for a chain ID mismatch, else the wallet's text. */
export function signInErrorText(e: unknown): string {
  if (isWrongChainError(e)) return NOT_ON_DEVNET;
  return e instanceof Error ? e.message : String(e);
}
