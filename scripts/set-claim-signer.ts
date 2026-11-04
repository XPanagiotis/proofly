// Turns QR claims on or off for the issuer of --keypair (Phase 2, until the Phase 3 dashboard).
// Sends set_claim_signer and prints the issuer's claim signer before and after.
//
//   npx tsx scripts/set-claim-signer.ts --keypair ~/.config/solana/proofly-issuer.json --signer <claim signer pubkey>
//   npx tsx scripts/set-claim-signer.ts --keypair ~/.config/solana/proofly-issuer.json --none
//
// --none revokes the claim signer immediately: it can no longer issue credentials (on-chain rule).
// Uses RPC_URL if set, else the public devnet endpoint; refuses anything that is not devnet.

import { parseArgs } from "node:util";
import {
  type Address,
  address,
  isAddress,
  none,
  some,
  unwrapOption,
} from "@solana/kit";
import {
  fetchMaybeIssuer,
  findIssuerPda,
  getSetClaimSignerInstruction,
} from "../app/generated/reviews";
import {
  devnetRpcUrl,
  explorerAddress,
  explorerTx,
  fail,
  loadKeypair,
  makeClient,
  send,
} from "./lib";

async function main() {
  const { values } = parseArgs({
    options: {
      keypair: { type: "string" },
      signer: { type: "string" },
      none: { type: "boolean" },
    },
  });
  if (!values.keypair) fail("--keypair <path> is required");
  if (!!values.signer === !!values.none)
    fail("give exactly one of --signer <pubkey> or --none");
  if (values.signer && !isAddress(values.signer))
    fail("--signer is not a valid address");
  const next: Address | null = values.signer ? address(values.signer) : null;

  const url = devnetRpcUrl();
  const authority = await loadKeypair(values.keypair);
  const client = makeClient(url, authority);
  const [issuer] = await findIssuerPda({ creator: authority.address });

  const before = await fetchMaybeIssuer(client.rpc, issuer);
  if (!before.exists) fail(`no issuer for ${authority.address}`);
  if (before.data.authority !== authority.address)
    fail(`--keypair is not the issuer's authority (${before.data.authority})`);
  const current = unwrapOption(before.data.claimSigner);
  console.log(`Issuer:       ${before.data.name}  ${explorerAddress(issuer)}`);
  console.log(`Claim signer: ${current ?? "(none)"}  (before)`);
  if (current === next) {
    console.log("Already set. Nothing to send.");
    return;
  }
  if (next === authority.address)
    console.log(
      "Note: the claim signer is the authority itself; usually it is a separate server key."
    );

  const sig = await send(client, [
    getSetClaimSignerInstruction({
      issuer,
      authority,
      claimSigner: next ? some(next) : none(),
    }),
  ]);
  console.log(`✓ set_claim_signer  ${explorerTx(sig)}`);

  const after = await fetchMaybeIssuer(client.rpc, issuer, {
    commitment: "confirmed",
  });
  if (!after.exists) fail("issuer disappeared");
  console.log(
    `Claim signer: ${unwrapOption(after.data.claimSigner) ?? "(none)"}  (after)`
  );
}

main().catch((err) => fail(err instanceof Error ? err.message : String(err)));
