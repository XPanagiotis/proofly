// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { type Address, address } from "@solana/kit";
import { type ClaimDeps, type ClaimSession, claim } from "./claim";
import { HttpError } from "./http";
import { claimToken, codeFor, intervalOf } from "./qr-code";

const SESSION = address("11111111111111111111111111111112");
const ISSUER = address("11111111111111111111111111111113");
const SIGNER = address("11111111111111111111111111111114");
const WALLET = address("9GzGc1ZDmYqZ4bGLX3qSSpDuGhkwQZ6S1qxMHB4DfdAB");
const T0 = 1_793_000_010_000;
const NOW_S = Math.floor(T0 / 1000);

type Row = {
  session: Address;
  wallet: Address;
  ip: string;
  sig?: string;
  toppedUp: boolean;
};

function setup(
  over: Partial<ClaimSession> = {},
  opts: { status?: "confirmed" | "pending" } = {}
) {
  const rows: Row[] = [];
  const sent: { topUp: boolean }[] = [];
  const session: ClaimSession = {
    address: SESSION,
    issuer: ISSUER,
    claimSigner: SIGNER,
    claimStart: NOW_S - 60,
    claimEnd: NOW_S + 3600,
    maxParticipants: 40,
    issuedCount: 23,
    ...over,
  };
  const deps: ClaimDeps = {
    now: T0,
    qrSecret: "k",
    serverSigner: SIGNER,
    store: {
      async countByWallet(w) {
        return rows.filter((r) => r.wallet === w).length;
      },
      async countByIpAndSession(ip, s) {
        return rows.filter((r) => r.ip === ip && r.session === s).length;
      },
      async hasToppedUp(w) {
        return rows.some((r) => r.wallet === w && r.toppedUp && r.sig);
      },
      async insertAttempt(r) {
        rows.push({ ...r, toppedUp: false });
        return rows.length - 1;
      },
      async recordTx(id, sig, toppedUp) {
        Object.assign(rows[id], { sig, toppedUp });
      },
    },
    loadSession: async () => session,
    credentialExists: async () => false,
    balance: async (a) => (a === SIGNER ? 2_000_000_000n : 0n),
    send: async ({ topUp }) => {
      sent.push({ topUp });
      return {
        signature: `sig${sent.length}`,
        status: opts.status ?? "confirmed",
      };
    },
  };
  return { deps, rows, sent };
}

const token = (now = T0) =>
  claimToken(SESSION, codeFor("k", SESSION, intervalOf(now)));
const status = (s: number) => (e: unknown) =>
  e instanceof HttpError && e.status === s;

test("a QR code older than 60 seconds is rejected with 400 and nothing is sent", async () => {
  const { deps, rows, sent } = setup();
  await assert.rejects(
    claim({ token: token(T0 - 61_000), wallet: WALLET, ip: "1.2.3.4" }, deps),
    status(400)
  );
  assert.equal(rows.length + sent.length, 0);
});

test("a fresh claim sends issue_credential with a top-up and records it", async () => {
  const { deps, rows, sent } = setup();
  const r = await claim(
    { token: token(), wallet: WALLET, ip: "1.2.3.4" },
    deps
  );
  assert.deepEqual(r, {
    signature: "sig1",
    status: "confirmed",
    session: SESSION,
    toppedUp: true,
  });
  assert.deepEqual(sent, [{ topUp: true }]);
  assert.equal(rows[0].sig, "sig1");
});

test("top-up only once per wallet; a pending transaction does not count as topped up", async () => {
  const pending = setup({}, { status: "pending" });
  await claim({ token: token(), wallet: WALLET, ip: "ip" }, pending.deps);
  assert.equal(pending.rows[0].toppedUp, false);
  await claim({ token: token(), wallet: WALLET, ip: "ip" }, pending.deps);
  assert.deepEqual(pending.sent, [{ topUp: true }, { topUp: true }]);

  const done = setup();
  await claim({ token: token(), wallet: WALLET, ip: "ip" }, done.deps);
  await claim({ token: token(), wallet: WALLET, ip: "ip" }, done.deps);
  assert.deepEqual(done.sent, [{ topUp: true }, { topUp: false }]);
});

test("the wallet limit is strict (429), the IP limit allows a whole room", async () => {
  const { deps } = setup();
  for (let i = 0; i < 5; i++)
    await claim({ token: token(), wallet: WALLET, ip: "ip" }, deps);
  await assert.rejects(
    claim({ token: token(), wallet: WALLET, ip: "ip" }, deps),
    status(429)
  );

  const room = setup({ maxParticipants: 40 });
  // 40 different wallets behind one Wi-Fi all pass the IP limit
  const { generateKeyPairSigner } = await import("@solana/kit");
  for (let i = 0; i < 40; i++) {
    const w = (await generateKeyPairSigner()).address;
    await claim({ token: token(), wallet: w, ip: "wifi" }, room.deps);
  }
  assert.equal(room.sent.length, 40);
});

test("closed window, full session or inactive claim signer → 409 without sending", async () => {
  for (const over of [
    { claimEnd: NOW_S - 1 },
    { claimStart: NOW_S + 10 },
    { issuedCount: 40 },
    { claimSigner: null },
  ]) {
    const { deps, sent } = setup(over);
    await assert.rejects(
      claim({ token: token(), wallet: WALLET, ip: "ip" }, deps),
      status(409)
    );
    assert.equal(sent.length, 0);
  }
});

test("claim signer below 0.5 SOL → 503", async () => {
  const { deps } = setup();
  deps.balance = async () => 100_000_000n;
  await assert.rejects(
    claim({ token: token(), wallet: WALLET, ip: "ip" }, deps),
    status(503)
  );
});
