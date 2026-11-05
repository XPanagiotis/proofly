// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { NOT_ON_DEVNET, isWrongChainError, signInErrorText } from "./wallet-errors";

const withCode = (message: string, code: number) =>
  Object.assign(new Error(message), { code });

test("chain ID in the text → the Devnet instructions (with or without a code, any spelling)", () => {
  for (const e of [
    new Error("Chain ID mismatch"),
    new Error("Invalid chainId: expected mainnet"),
    withCode("chain_id does not match the current network", -32000),
    withCode("Requested Chain ID is not supported", 4100),
    "chain id mismatch",
  ])
    assert.equal(signInErrorText(e), NOT_ON_DEVNET, String(e));
});

test("code -32000 with a network word → Devnet; also when nested in cause or error", () => {
  assert.ok(isWrongChainError(withCode("Message is for devnet, wallet is on mainnet", -32000)));
  assert.ok(isWrongChainError(withCode("Invalid network", -32000)));
  assert.ok(
    isWrongChainError(new Error("Sign message failed", { cause: withCode("wrong cluster", -32000) }))
  );
  assert.ok(isWrongChainError({ message: "outer", error: { code: "-32000", message: "wrong chain" } }));
});

test("any other error keeps the wallet's own text", () => {
  for (const [e, text] of [
    [withCode("User rejected the request.", 4001), "User rejected the request."],
    [withCode("Invalid input: domain mismatch", -32000), "Invalid input: domain mismatch"],
    [withCode("Invalid input", -32000), "Invalid input"],
    [new Error("Phantom cannot sign messages"), "Phantom cannot sign messages"],
    [new Error("Blockchain explorer unreachable"), "Blockchain explorer unreachable"],
  ] as const)
    assert.equal(signInErrorText(e), text);
  assert.equal(signInErrorText("plain string"), "plain string");
});
