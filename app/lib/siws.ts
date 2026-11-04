// Sign In With Solana (SIWS): the one message format for the browser, the scripts and the server
// (docs/spec.md, "Η σύνδεση του εκδότη"). Pure module: no secrets, no `server-only`, no Node-only imports.
//
// The wallet signs the UTF-8 bytes of the message with `signMessage` (free, no transaction). The server
// checks: the domain is the request's host, the signature matches the address, the time window is valid,
// and then consumes the nonce in `auth_nonces` (one use, 5 minutes).

import {
  type Address,
  assertIsSignatureBytes,
  getBase58Encoder,
  getPublicKeyFromAddress,
  isAddress,
  verifySignature,
} from "@solana/kit";

export const SIWS_STATEMENT = "Sign in to Proofly as an event issuer.";
export const SIWS_CHAIN = "devnet";
export const SIWS_TTL_MS = 5 * 60 * 1000; // same as the nonce
const CLOCK_SKEW_MS = 60 * 1000;

export type SiwsFields = {
  domain: string; // host, e.g. proofly-chi-two.vercel.app or localhost:3000
  address: Address;
  uri: string; // origin, e.g. https://proofly-chi-two.vercel.app
  nonce: string;
  issuedAt: string; // ISO 8601
  expirationTime: string; // ISO 8601
};

export function buildSiwsMessage(f: SiwsFields): string {
  return [
    `${f.domain} wants you to sign in with your Solana account:`,
    f.address,
    "",
    SIWS_STATEMENT,
    "",
    `URI: ${f.uri}`,
    "Version: 1",
    `Chain ID: ${SIWS_CHAIN}`,
    `Nonce: ${f.nonce}`,
    `Issued At: ${f.issuedAt}`,
    `Expiration Time: ${f.expirationTime}`,
  ].join("\n");
}

/** Fields for a new message: issued now, expires with the nonce. */
export function newSiwsFields(
  origin: string,
  address: Address,
  nonce: string,
  now = Date.now()
): SiwsFields {
  const url = new URL(origin);
  return {
    domain: url.host,
    address,
    uri: url.origin,
    nonce,
    issuedAt: new Date(now).toISOString(),
    expirationTime: new Date(now + SIWS_TTL_MS).toISOString(),
  };
}

const MESSAGE_RE = new RegExp(
  [
    "^(?<domain>[^\\s]+) wants you to sign in with your Solana account:",
    "(?<address>[1-9A-HJ-NP-Za-km-z]{32,44})",
    "",
    escapeRe(SIWS_STATEMENT),
    "",
    "URI: (?<uri>[^\\s]+)",
    "Version: 1",
    `Chain ID: ${SIWS_CHAIN}`,
    "Nonce: (?<nonce>[0-9a-f]{32})",
    "Issued At: (?<issuedAt>[^\\s]+)",
    "Expiration Time: (?<expirationTime>[^\\s]+)$",
  ].join("\\n")
);

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Strict parse: the message must be exactly what buildSiwsMessage produces. Returns null otherwise. */
export function parseSiwsMessage(message: string): SiwsFields | null {
  const m = MESSAGE_RE.exec(message);
  if (!m?.groups) return null;
  const g = m.groups;
  if (!isAddress(g.address)) return null;
  if (
    Number.isNaN(Date.parse(g.issuedAt)) ||
    Number.isNaN(Date.parse(g.expirationTime))
  )
    return null;
  const fields: SiwsFields = {
    domain: g.domain,
    address: g.address,
    uri: g.uri,
    nonce: g.nonce,
    issuedAt: g.issuedAt,
    expirationTime: g.expirationTime,
  };
  // Re-build and compare, so nothing outside the known fields can slip through.
  return buildSiwsMessage(fields) === message ? fields : null;
}

export type SiwsResult =
  { ok: true; address: Address; nonce: string } | { ok: false; reason: string };

/**
 * Checks the message and its signature (base58), but not the nonce: the caller consumes it in the
 * database only after this returns ok, so a bad signature never burns a valid nonce.
 */
export async function verifySiws(input: {
  message: string;
  signature: string;
  expectedDomain: string;
  now?: number;
}): Promise<SiwsResult> {
  const now = input.now ?? Date.now();
  const f = parseSiwsMessage(input.message);
  if (!f) return { ok: false, reason: "malformed message" };
  if (f.domain !== input.expectedDomain)
    return { ok: false, reason: "wrong domain" };
  if (new URL(f.uri).host !== f.domain)
    return { ok: false, reason: "URI does not match domain" };
  const issued = Date.parse(f.issuedAt);
  const expires = Date.parse(f.expirationTime);
  if (issued > now + CLOCK_SKEW_MS)
    return { ok: false, reason: "issued in the future" };
  if (expires <= now) return { ok: false, reason: "message expired" };
  if (expires - issued > SIWS_TTL_MS)
    return { ok: false, reason: "message valid for too long" };

  let sig: Uint8Array;
  try {
    sig = new Uint8Array(getBase58Encoder().encode(input.signature));
    assertIsSignatureBytes(sig);
  } catch {
    return { ok: false, reason: "malformed signature" };
  }
  const key = await getPublicKeyFromAddress(f.address);
  const valid = await verifySignature(
    key,
    sig,
    new TextEncoder().encode(input.message)
  );
  if (!valid) return { ok: false, reason: "bad signature" };
  return { ok: true, address: f.address, nonce: f.nonce };
}

/** 16 random bytes as hex: the nonce format the message accepts. */
export function newNonce(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
}
