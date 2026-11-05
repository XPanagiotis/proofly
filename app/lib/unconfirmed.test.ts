// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  UNCONFIRMED_WAIT_MS,
  isUnconfirmed,
  lastValidBlockHeightOf,
  unconfirmedAction,
  unconfirmedFrom,
} from "./unconfirmed";

// The shape of kit's SolanaError FAILED_TO_EXECUTE_TRANSACTION_PLAN for one failed transaction.
const planError = (h: bigint) =>
  Object.assign(new Error("failed to execute"), {
    context: {
      __code: 7618003,
      transactionPlanResult: {
        kind: "single",
        status: "failed",
        planType: "transactionPlanResult",
        context: {
          message: { lifetimeConstraint: { blockhash: "x", lastValidBlockHeight: h } },
        },
        error: new Error("timeout"),
      },
    },
  });

test("unconfirmed: lastValidBlockHeight is read from kit's failed plan result, nested or in cause", () => {
  assert.equal(lastValidBlockHeightOf(planError(1234n)), 1234n);
  const nested = Object.assign(new Error("x"), {
    context: {
      transactionPlanResult: {
        kind: "sequential",
        plans: [
          { kind: "single", context: {} },
          planError(77n).context.transactionPlanResult,
        ],
      },
    },
  });
  assert.equal(lastValidBlockHeightOf(nested), 77n);
  assert.equal(lastValidBlockHeightOf(new Error("wrap", { cause: planError(5n) })), 5n);
  assert.equal(lastValidBlockHeightOf(new Error("User rejected the request")), null);
  assert.equal(lastValidBlockHeightOf("string"), null);
  // a cycle does not loop
  const a: Record<string, unknown> = {};
  a.cause = a;
  assert.equal(lastValidBlockHeightOf(a), null);
});

test("unconfirmed: unconfirmedFrom stores the height as a string, or only the time", () => {
  assert.deepEqual(unconfirmedFrom(planError(9n), 100), { since: 100, lastValidBlockHeight: "9" });
  assert.deepEqual(unconfirmedFrom(new Error("x"), 100), { since: 100 });
  assert.equal(isUnconfirmed(JSON.parse(JSON.stringify(unconfirmedFrom(planError(9n), 1)))), true);
  assert.equal(isUnconfirmed(undefined), true);
  assert.equal(isUnconfirmed({ since: "1" }), false);
  assert.equal(isUnconfirmed({ since: 1, lastValidBlockHeight: "1e9" }), false);
});

test("unconfirmed: the account exists → send, whatever the time", () => {
  for (const u of [{ since: 0 }, { since: 0, lastValidBlockHeight: "10" }])
    assert.equal(unconfirmedAction({ u, exists: true, now: 10 ** 9, blockHeight: 999n }), "send");
});

test("unconfirmed: a failed read never drops", () => {
  assert.equal(
    unconfirmedAction({ u: { since: 0 }, exists: null, now: 10 ** 9, blockHeight: 10n ** 9n }),
    "wait"
  );
});

test("unconfirmed: with lastValidBlockHeight, drop only past it; at or below it, or unknown height, wait", () => {
  const u = { since: 0, lastValidBlockHeight: "100" };
  const at = (blockHeight: bigint | null, now = 10 ** 9) =>
    unconfirmedAction({ u, exists: false, now, blockHeight });
  assert.equal(at(101n), "drop");
  assert.equal(at(100n), "wait");
  assert.equal(at(50n), "wait");
  // the 3 minutes do not override a known height
  assert.equal(at(null), "wait");
  assert.equal(at(101n, 1), "drop");
});

test("unconfirmed: without lastValidBlockHeight, drop only after 3 minutes", () => {
  const u = { since: 1_000 };
  const at = (now: number) => unconfirmedAction({ u, exists: false, now, blockHeight: null });
  assert.equal(at(1_000 + UNCONFIRMED_WAIT_MS), "wait");
  assert.equal(at(1_001 + UNCONFIRMED_WAIT_MS), "drop");
  assert.equal(at(1_000), "wait");
});

test("unconfirmed: a wallet rejection (code 4001 or 'User rejected'), even wrapped, means nothing was signed", async () => {
  const { isWalletRejection } = await import("./unconfirmed");
  assert.equal(isWalletRejection(new Error("User rejected the request.")), true);
  assert.equal(isWalletRejection(Object.assign(new Error("x"), { code: 4001 })), true);
  assert.equal(
    isWalletRejection(new Error("wrap", { cause: Object.assign(new Error("y"), { code: 4001 }) })),
    true
  );
  const wrapped = Object.assign(new Error("failed to execute"), {
    context: {
      transactionPlanResult: {
        kind: "single",
        status: "failed",
        error: new Error("User rejected the request."),
      },
    },
  });
  assert.equal(isWalletRejection(wrapped), true);
  assert.equal(isWalletRejection(planError(1n)), false);
  assert.equal(isWalletRejection(new Error("Transaction confirmation timed out")), false);
  assert.equal(isWalletRejection(null), false);
});
