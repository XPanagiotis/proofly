// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { REVIEWS_ERROR__CLAIM_WINDOW_CLOSED } from "../../generated/reviews";
import { HttpError } from "./http";
import { createQueue, customErrorCode, toClaimHttpError } from "./tx";

test("queue runs tasks one at a time, and a failure does not block the next", async () => {
  const enqueue = createQueue();
  const log: string[] = [];
  const task =
    (name: string, ms: number, fail = false) =>
    async () => {
      log.push(`start ${name}`);
      await new Promise((r) => setTimeout(r, ms));
      log.push(`end ${name}`);
      if (fail) throw new Error(name);
      return name;
    };
  const a = enqueue(task("a", 20, true));
  const b = enqueue(task("b", 5));
  await assert.rejects(a);
  assert.equal(await b, "b");
  assert.deepEqual(log, ["start a", "end a", "start b", "end b"]);
});

test("a program error in a transaction status becomes a readable 409", () => {
  const err = {
    InstructionError: [0, { Custom: REVIEWS_ERROR__CLAIM_WINDOW_CLOSED }],
  };
  assert.equal(customErrorCode(err), REVIEWS_ERROR__CLAIM_WINDOW_CLOSED);
  assert.throws(
    () => toClaimHttpError(err),
    (e: unknown) =>
      e instanceof HttpError && e.status === 409 && /window/.test(e.message)
  );
  const other = new Error("boom");
  assert.throws(
    () => toClaimHttpError(other),
    (e: unknown) => e === other
  );
});
