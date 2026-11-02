// Flow Γ (docs/spec.md): issue credentials from a CSV of addresses, signed by the issuer's authority.
// Every new holder also gets 0.01 devnet SOL in the same transaction.
//
// Participation (one session):
//   npx tsx scripts/issue.ts --keypair ~/.config/solana/proofly-issuer.json --csv list.csv --event 1 --session 1
// Expertise (one topic; creates the topic if it does not exist):
//   npx tsx scripts/issue.ts --keypair <path> --csv list.csv --topic 1 --level 2 [--topic-name "Rust"]
//
// Options: --creator <address> if the issuer was created by a different key than the authority.
// The CSV takes the address from the first column; blank lines, '#' comments and a header row are skipped.

import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import {
  type Address,
  type Instruction,
  address,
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
    },
  });

  const url = devnetRpcUrl();
  if (!values.keypair) fail("--keypair <path> is required");
  if (!values.csv) fail("--csv <file> is required");
  const participation =
    values.event !== undefined || values.session !== undefined;
  const expertise = values.topic !== undefined;
  if (participation === expertise)
    fail("use either --event and --session, or --topic and --level");

  const authority = await loadKeypair(values.keypair);
  const client = makeClient(url, authority);
  const holders = parseCsv(values.csv);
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
        transferSol(authority, holder, TOP_UP_LAMPORTS),
      ]);
      console.log(`issued ${holder}: ${explorerTx(sig)}`);
      issued++;
    } catch (err) {
      console.error(
        `FAILED ${holder}: ${err instanceof Error ? err.message : String(err)}`
      );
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
