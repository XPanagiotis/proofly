// Flow Γ (docs/spec.md): issue credentials from a CSV of addresses, signed by the issuer's authority.
// Every new holder also gets 0.01 devnet SOL in the same transaction.
//
// Participation (one session):
//   npx tsx scripts/issue.ts --keypair ~/.config/solana/proofly-issuer.json --csv list.csv --event 1 --session 1
// Expertise (one topic; creates the topic if it does not exist):
//   npx tsx scripts/issue.ts --keypair <path> --csv list.csv --topic 1 --level 2 [--topic-name "Rust"]
//
// On-chain rejection test (acceptance criterion 6: a claim outside the window fails on-chain):
//   npx tsx scripts/issue.ts --keypair <path> --event 1 --session 1 --random-holder --no-preflight
// --random-holder: one fresh address that holds nothing, instead of --csv (no top-up).
// --no-preflight: send without the simulation that would stop the transaction before the chain,
//   so the program itself rejects it (ClaimWindowClosed = 6007 = 0x1777) in a failed transaction
//   on Explorer. With --random-holder it refuses to run while the window is open, so the test can
//   never issue a real credential or raise issued_count.
//
// Options: --creator <address> if the issuer was created by a different key than the authority.
// The CSV takes the address from the first column; blank lines, '#' comments and a header row are skipped.

import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import {
  type Address,
  type Instruction,
  address,
  generateKeyPairSigner,
  getSignatureFromTransaction,
  isAddress,
} from "@solana/kit";
import {
  fetchMaybeCredential,
  fetchMaybeIssuer,
  fetchMaybeSession,
  fetchMaybeTopic,
  findCredentialPda,
  findEventPda,
  findIssueExpertiseCredentialPda,
  findIssuerPda,
  findSessionPda,
  findTopicPda,
  getCreateTopicInstructionAsync,
  getIssueCredentialInstructionAsync,
  getIssueExpertiseInstructionAsync,
} from "../app/generated/reviews";
import {
  TOP_UP_LAMPORTS,
  devnetRpcUrl,
  explorerAddress,
  explorerTx,
  fail,
  loadKeypair,
  makeClient,
  send,
  transferSol,
} from "./lib";

function parseCsv(file: string): Address[] {
  const seen = new Set<string>();
  const out: Address[] = [];
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  lines.forEach((line, i) => {
    const cell = line.split(",")[0]?.trim().replace(/^"|"$/g, "") ?? "";
    if (!cell || cell.startsWith("#")) return;
    if (!isAddress(cell)) {
      if (i === 0) return; // header row
      fail(`line ${i + 1}: "${cell}" is not a valid address`);
    }
    if (seen.has(cell)) return;
    seen.add(cell);
    out.push(address(cell));
  });
  return out;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

/** Walks an error, its cause and kit's failed plan result (context.transactionPlanResult). */
function walk(err: unknown, visit: (v: Record<string, unknown>) => void) {
  const seen = new Set<unknown>();
  const go = (v: unknown, depth: number) => {
    if (!isObj(v) || seen.has(v) || depth > 12) return;
    seen.add(v);
    visit(v);
    go(v.cause, depth + 1);
    go(v.error, depth + 1);
    if (isObj(v.context)) {
      go(v.context, depth + 1);
      go(v.context.transactionPlanResult, depth + 1);
    }
  };
  go(err, 0);
}

/** The signature of the transaction a send error refers to, if it was signed (so it may be on-chain). */
function failedSignature(err: unknown): string | null {
  let sig: string | null = null;
  walk(err, (v) => {
    if (sig || !isObj(v.context) || !isObj(v.context.transaction)) return;
    try {
      sig = getSignatureFromTransaction(v.context.transaction as never);
    } catch {
      // not signed yet
    }
  });
  return sig;
}

/** The custom program error code (e.g. 6007) inside a send error, if any. */
function programErrorCode(err: unknown): number | null {
  let code: number | null = null;
  walk(err, (v) => {
    if (code === null && isObj(v.context) && typeof v.context.code === "number" && v.context.code >= 6000)
      code = v.context.code;
  });
  return code;
}

function parseId(value: string | undefined, name: string): bigint {
  if (value === undefined || !/^\d+$/.test(value))
    fail(`--${name} must be a non-negative integer`);
  return BigInt(value);
}

async function main() {
  const { values } = parseArgs({
    options: {
      keypair: { type: "string" },
      csv: { type: "string" },
      creator: { type: "string" },
      event: { type: "string" },
      session: { type: "string" },
      topic: { type: "string" },
      level: { type: "string" },
      "topic-name": { type: "string" },
      "random-holder": { type: "boolean" },
      "no-preflight": { type: "boolean" },
    },
  });

  const url = devnetRpcUrl();
  if (!values.keypair) fail("--keypair <path> is required");
  const randomHolder = values["random-holder"] === true;
  if (!values.csv && !randomHolder)
    fail("--csv <file> is required (or --random-holder)");
  if (values.csv && randomHolder) fail("use either --csv or --random-holder");
  const participation =
    values.event !== undefined || values.session !== undefined;
  const expertise = values.topic !== undefined;
  if (participation === expertise)
    fail("use either --event and --session, or --topic and --level");

  if (randomHolder && expertise)
    fail("--random-holder is only for a participation test (--event/--session)");
  const authority = await loadKeypair(values.keypair);
  const client = makeClient(url, authority, {
    skipPreflight: values["no-preflight"] === true,
  });
  if (values["no-preflight"])
    console.log("No preflight: the program itself accepts or rejects each transaction.");
  const holders = randomHolder
    ? [(await generateKeyPairSigner()).address]
    : parseCsv(values.csv!);
  if (holders.length === 0) fail("no addresses in the CSV");

  const creator = values.creator ? address(values.creator) : authority.address;
  const [issuer] = await findIssuerPda({ creator });
  const issuerAccount = await fetchMaybeIssuer(client.rpc, issuer);
  if (!issuerAccount.exists) fail(`no issuer for creator ${creator}`);
  if (issuerAccount.data.authority !== authority.address) {
    fail(
      `the keypair is not the issuer's authority (${issuerAccount.data.authority})`
    );
  }
  console.log(`Issuer: ${issuerAccount.data.name} (${issuer})`);

  // Per holder: the credential address, and the instruction that issues it.
  let target: {
    credentialFor: (holder: Address) => Promise<Address>;
    issue: (holder: Address) => Promise<Instruction>;
  };

  if (participation) {
    const eventId = parseId(values.event, "event");
    const sessionId = parseId(values.session, "session");
    const [event] = await findEventPda({ issuer, eventId });
    const [session] = await findSessionPda({ event, sessionId });
    const sessionAccount = await fetchMaybeSession(client.rpc, session);
    if (!sessionAccount.exists)
      fail(`session ${eventId}/${sessionId} does not exist`);
    const { claimStart, claimEnd, issuedCount, maxParticipants } =
      sessionAccount.data;
    const iso = (t: bigint) => new Date(Number(t) * 1000).toISOString();
    console.log(
      `Participation for session ${eventId}/${sessionId}: window ${iso(claimStart)} → ${iso(claimEnd)}, ` +
        `${issuedCount}/${maxParticipants} issued`
    );
    if (randomHolder) {
      const now = BigInt(Math.floor(Date.now() / 1000));
      if (now >= claimStart && now <= claimEnd)
        fail(
          "the window is still open: --random-holder would issue a real credential. Run it after " +
            iso(claimEnd)
        );
      console.log(`Random holder ${holders[0]} (holds nothing). Expect ClaimWindowClosed (6007, 0x1777).`);
    }
    target = {
      credentialFor: async (holder) =>
        (await findCredentialPda({ session, holder }))[0],
      issue: (holder) =>
        getIssueCredentialInstructionAsync({
          issuer,
          session,
          signer: authority,
          holder,
        }),
    };
  } else {
    const topicId = parseId(values.topic, "topic");
    const level = Number(values.level);
    if (!Number.isInteger(level) || level < 1 || level > 3)
      fail("--level must be 1, 2 or 3");
    const [topic] = await findTopicPda({ issuer, topicId });
    const topicAccount = await fetchMaybeTopic(client.rpc, topic);
    if (topicAccount.exists) {
      console.log(`Topic ${topicId}: ${topicAccount.data.name}`);
    } else {
      const name = values["topic-name"];
      if (!name)
        fail(`topic ${topicId} does not exist; pass --topic-name to create it`);
      const sig = await send(client, [
        await getCreateTopicInstructionAsync({
          issuer,
          authority,
          topicId,
          name,
        }),
      ]);
      console.log(`Created topic ${topicId} "${name}": ${explorerTx(sig)}`);
    }
    console.log(`Expertise level ${level} for topic ${topicId}`);
    target = {
      credentialFor: async (holder) =>
        (await findIssueExpertiseCredentialPda({ topic, holder }))[0],
      issue: (holder) =>
        getIssueExpertiseInstructionAsync({
          issuer,
          topic,
          authority,
          holder,
          level,
        }),
    };
  }

  let issued = 0;
  let skipped = 0;
  let failed = 0;
  for (const holder of holders) {
    try {
      const credential = await target.credentialFor(holder);
      if ((await fetchMaybeCredential(client.rpc, credential)).exists) {
        console.log(`skip   ${holder}: already holds this credential`);
        skipped++;
        continue;
      }
      const sig = await send(client, [
        await target.issue(holder),
        // a throwaway test holder gets no SOL
        ...(randomHolder ? [] : [transferSol(authority, holder, TOP_UP_LAMPORTS)]),
      ]);
      console.log(`issued ${holder}: ${explorerTx(sig)}`);
      issued++;
    } catch (err) {
      console.error(
        `FAILED ${holder}: ${err instanceof Error ? err.message : String(err)}`
      );
      const code = programErrorCode(err);
      if (code !== null)
        console.error(`       program error ${code} (0x${code.toString(16)})`);
      const sig = failedSignature(err);
      if (sig) console.error(`       failed transaction on-chain: ${explorerTx(sig)}`);
      failed++;
    }
  }

  console.log(
    `\nDone: ${issued} issued, ${skipped} skipped, ${failed} failed.`
  );
  console.log(`Issuer on Explorer: ${explorerAddress(issuer)}`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => fail(err instanceof Error ? err.message : String(err)));
