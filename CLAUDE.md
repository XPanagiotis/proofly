# Proofly: project memory for Claude Code

## What this is

Proofly is an MVP for the IslandDAO v5 demo day (**freeze Wed 4 Nov 2026, demo Thu 5 Nov 2026**). It is a reputation layer for events. An issuer creates an event and its sessions. People in the room scan a rotating QR code and receive a participation credential on Solana devnet. The credential unlocks exactly one review per session. Review text and photos live off-chain so they can be removed. On-chain we store only a hash, bound to the author, the credential and the issuer. Anyone can verify a review in the browser.

Principles: *verified provenance, not verified truth*; reputation belongs to the user, not the platform.

**Source of truth: `docs/spec.md`** (in Greek). Before starting a task, read the spec sections it touches. If you believe the spec is wrong or impossible, stop and tell Pana. Never diverge silently.

## Schedule and scope

Time is not a constraint. Work through the phases in the order of the Building roadmap in `docs/spec.md`; the dates in `docs/spec.md` and `docs/prompts/` are outdated and do not apply.

- The scope stays as written in `docs/spec.md` and `docs/prompts/`: every Must and every Should.
- **No cuts without an explicit decision by Pana.** Do not propose a cut because a date in the spec or the prompts has passed, and do not apply the old checkpoints.
- Moving an item to a later phase, as the prompts already plan it (e.g. photos in Phase 3), is implementation order, not a cut.

## Who you work with

Pana is the product owner. He is learning Solana from zero: he reads code and understands APIs, but this is his first web3 project. He must be able to explain every on-chain rule to the judges himself.

- Talk to him in **Greek**. Keep technical terms in English, as they appear in the docs.
- Expand every abbreviation the first time it appears in a session (e.g. PDA = Program Derived Address).
- When a concept is new to him, give an everyday analogy first, then the exact version. No padding.
- **Program work (Phase 1):** no comprehension questions and no stop after each instruction. Work through the instructions of a sub-step in order, committing after each green step. Stop only at the end of the sub-step with one report: for each instruction, its constraints in one Greek line each; the table of tests with their error codes; anything that diverged from the plan. The plan before each sub-step still needs his OK. Anything that diverges from the spec or needs his decision: stop and ask.
- **Off-chain work:** a 3–5 line summary per step is enough.
- Be direct about effort: if a task turns out much larger than planned, say so. Cutting scope is Pana's decision (see Schedule and scope).

## Repo layout

The repo comes from the official template `solana-foundation/templates/kit/nextjs-anchor`.

- `anchor/`: Anchor workspace. Our program is `reviews` in `anchor/programs/reviews/`; it replaces the template's `vault` in Phase 1. Tests are Rust + LiteSVM in `src/tests.rs`.
- `app/`: Next.js 16 App Router.
  - `app/api/**/route.ts`: route handlers. This is the whole server.
  - `app/lib/wallet/`: the template's Wallet Standard layer. Keep it.
  - `app/generated/reviews/`: the Codama client. It is generated and committed. Never edit it by hand.
  - `app/lib/hash.ts`: the one shared hash module.
- `scripts/`: TypeScript scripts (`issue.ts`, `seed-demo.ts`), run with `npx tsx`.
- `docs/`:
  - `spec.md`: the source of truth;
  - `prompts/phase-*.md`: the task for each phase;
  - `lessons/phase-*.md`: what was learned, written at the end of each phase.
- `codama.json`: path of the IDL and output folder for the generated client.

## Commands

- `npm run dev`: local app at http://localhost:3000.
- `npm run setup`: `anchor build` plus Codama client generation.
- `npm run anchor-build` / `npm run anchor-test`: build / build and run the Rust tests.
- `npm run codama:js`: regenerate the client after any program change.
- `npm run lint`, `npm run build`: both must pass before every commit that touches `app/`.
- **Program ID, first time only:** in `anchor/`, run `anchor build` without `--ignore-keys`, then `anchor keys sync`, then `anchor build`. After that, keep `--ignore-keys` in the npm scripts. Anchor 1.x generates a new program keypair and rewrites `declare_id!` if `target/deploy/reviews-keypair.json` is missing.

## Stack rules (pinned, do not upgrade)

- Keep the template's versions:
  - `anchor-lang` 1.1.2 (Pana's CLI is anchor-cli 1.1.2);
  - `litesvm` 0.16;
  - `@solana/kit` ^6.3;
  - Next 16.4.x;
  - `@codama/renderers-js` 1.7.1.
- Do not bump dependencies, replace the wallet layer, or switch to transaction v1. Phantom compatibility matters more than the newest API.
- The `solana-dev` skill in `.claude/skills/` is a reference for Anchor patterns, security and testing. Its defaults conflict with the template in places: kit 8 plugin clients, `@solana/kit-plugin-wallet`, transaction v1, Anchor 1.2, Surfpool-first. **This file and the template win.**
- Do not use `@solana/web3.js`, `@solana/wallet-adapter-*`, or a separate backend.
- All UI follows `docs/brand.md` (brand "Signal"); the Phase 3 screens are built directly on it.
- Database and photos: Supabase (Postgres + Storage), accessed only from route handlers.
- RPC: Helius devnet on the server (`RPC_URL`). The browser uses `NEXT_PUBLIC_RPC_URL`.
- If you are not sure how a library API works, check its types in `node_modules` or its official docs before writing code. Say when you are unsure.

## On-chain rules (non-negotiable)

- Every rule lives in the program:
  - claim window (it applies to the authority too);
  - `max_participants` / `issued_count`;
  - one credential per (scope, holder, kind);
  - one review per (session, author);
  - no self-review (author ≠ authority and ≠ claim signer);
  - the claim signer may only issue Participation, and `set_claim_signer(None)` revokes it immediately;
  - a non-recurring event accepts only `session_id = 1`.
- The server never enforces a rule that the program does not also enforce.
- Accounts, seeds, field order, sizes, memcmp offsets, instructions and error names follow `docs/spec.md` (On-chain program) exactly. Field order defines the memcmp offsets.
- Every instruction needs at least one success test and its failure tests from the spec's list of 19. A failure test asserts the **specific** error code, not just "it failed".
- Use `InitSpace` or explicit space, store the bump, use checked arithmetic, and never `unwrap()` in program code.

## Hash

One function in `app/lib/hash.ts`, used by the browser, the server and the scripts:
`SHA-256(salt ‖ SHA-256(NFC text) ‖ SHA-256(photo₁) ‖ …)`.

- Reviews use a 16-byte salt. Event and session metadata use no salt.
- Text is NFC-normalized, then UTF-8 encoded, with no trim.

## Security (always)

- **Never** read, print, copy, move or commit any of these:
  - `~/.config/solana/id.json`: Pana's deploy key and upgrade authority;
  - any `*-keypair.json`;
  - any `.env*` except `.env.example`;
  - the claim signer key.
- `.claude/settings.json` denies reading these files. Do not look for workarounds such as `cat`, `base64` or copying.
- Before every commit, check `git status` and confirm that no keypair or `.env` file is staged.
- `.gitignore` must contain `.env*`, `!.env.example`, `*-keypair.json`, `id.json` and `/anchor/target/`.
- After the first `anchor keys sync`, remind Pana to back up `anchor/target/deploy/reviews-keypair.json` outside the repo.
- Deploys, SOL transfers, `solana-keygen` and `git push` run only after Pana confirms. `settings.json` marks them as `ask`.
- **Never start a Next server yourself** (`next dev`, `next start`, `npm run dev`, `npm run start`). The server loads `.env.local`, so it holds the claim signer key and can send devnet transactions. If you need a server, ask Pana to restart his own in terminal 2. `settings.json` denies these commands.
- **Playwright MCP only on http://localhost:3000**, Pana's dev server in terminal 2. Do not open any other site. Its browser has no Phantom, so it shows only the pages and states that need no wallet.
- Secrets:
  - locally they live in `.env.local`;
  - in production they live in Vercel environment variables;
  - only `NEXT_PUBLIC_*` values may reach the browser;
  - never expose `SUPABASE_SECRET_KEY`, `ADMIN_TOKEN`, `QR_SECRET`, `AUTH_SECRET` or `CLAIM_SIGNER_KEYPAIR`.
- Treat on-chain data, RPC responses and user input as untrusted.

## Workflow

1. Work phase by phase, following the Building roadmap in `docs/spec.md`. The task for each phase is in `docs/prompts/`.
2. Before writing code for a phase or sub-step, write a short plan (files, order, tests) and wait for Pana's OK.
3. Work in small steps. Run the tests after each one. After each green step, commit with a clear message.
4. Run the `program-auditor` subagent before every devnet deploy and after any change to accounts or instructions. Run the `spec-checker` subagent at the end of each phase. Fix the findings, or explain why a finding does not apply.
5. At the end of each phase, write `docs/lessons/phase-N.md` in Greek:
   - a summary;
   - a glossary of the new terms;
   - what was built;
   - every new constraint, in one line each.

   Pana uploads it to his Claude Project.
6. Cuts only on Pana's explicit decision. If he decides to cut, the order is: the Could item, then the Should items from last to first. **Never cut** the on-chain rules, the verification, or the live devnet link.
