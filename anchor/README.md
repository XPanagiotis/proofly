# Anchor program: `reviews`

The Proofly on-chain program, built with [Anchor](https://www.anchor-lang.com/) 1.1.2. Accounts, seeds, instructions and errors follow [`docs/spec.md`](../docs/spec.md) (On-chain program).

Program ID: `H9EN3buevcZxGkbfTBwUxtM4u7JGRB1vassBSRA9MBNf` (not yet deployed to devnet).

## Layout

- `programs/reviews/src/state.rs`: the 6 accounts (`Issuer`, `Event`, `Session`, `Topic`, `Credential`, `Review`). Field order defines the memcmp offsets.
- `programs/reviews/src/constants.rs`: PDA seeds and limits.
- `programs/reviews/src/error.rs`: `ReviewsError`, codes 6000+ in locked order.
- `programs/reviews/src/instructions/`: one file per instruction.
- `programs/reviews/src/tests.rs`: Rust + LiteSVM tests.

## Build and test

From the repo root:

```bash
npm run anchor-build   # anchor build --ignore-keys
npm run anchor-test    # build, then cargo test
npm run codama:js      # regenerate app/generated/reviews from the IDL
```

`--ignore-keys` keeps the program ID above. Without it, Anchor 1.x generates a new program keypair if `target/deploy/reviews-keypair.json` is missing and rewrites `declare_id!`.
