# proofly

Live demo (Solana devnet): https://proofly-chi-two.vercel.app

Program on devnet: [`H9EN3buevcZxGkbfTBwUxtM4u7JGRB1vassBSRA9MBNf`](https://explorer.solana.com/address/H9EN3buevcZxGkbfTBwUxtM4u7JGRB1vassBSRA9MBNf?cluster=devnet) (first deployed 2 Nov 2026, slot 517932137)

Proofly: a reputation layer for events. Participation credentials on Solana devnet unlock one verifiable review per session. Built on the `solana-foundation/templates/kit/nextjs-anchor` template (Next.js, Tailwind CSS, `@solana/kit`, Anchor). The source of truth is [`docs/spec.md`](docs/spec.md).

## Getting Started

```shell
npm install
npm run setup   # Builds the Anchor program and generates the TypeScript client
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), and connect your wallet.

## What's Included

- **Wallet connection** via wallet-standard with auto-discovery and dropdown UI
- **Cluster switching** — devnet, testnet, mainnet, and localnet from the header
- **Wallet balance** display with airdrop button (devnet/testnet/localnet)
- **`reviews` program** — issuers, events, sessions, credentials and reviews (Anchor)
- **Toast notifications** with explorer links for every transaction
- **Error handling** — human-readable messages for common Solana and program errors
- **Codama-generated client** — type-safe program interactions using `@solana/kit`
- **Tailwind CSS v4** with light/dark mode toggle

## Stack

| Layer          | Technology                       |
| -------------- | -------------------------------- |
| Frontend       | Next.js 16, React 19, TypeScript |
| Styling        | Tailwind CSS v4                  |
| Solana Client  | `@solana/kit`, wallet-standard   |
| Program Client | Codama-generated, `@solana/kit`  |
| Program        | Anchor (Rust)                    |

## Project Structure

```
├── app/
│   ├── components/
│   │   ├── cluster-context.tsx  # Cluster state (React context + localStorage)
│   │   ├── cluster-select.tsx   # Cluster switcher dropdown
│   │   ├── grid-background.tsx  # Solana-branded decorative grid
│   │   ├── providers.tsx        # Wallet + theme providers
│   │   ├── theme-toggle.tsx     # Light/dark mode toggle
│   │   └── wallet-button.tsx    # Wallet connect/disconnect dropdown
│   ├── generated/reviews/      # Codama-generated program client
│   ├── lib/
│   │   ├── wallet/             # Wallet-standard connection layer
│   │   │   ├── types.ts        # Wallet types
│   │   │   ├── standard.ts     # Wallet discovery + session creation
│   │   │   ├── signer.ts       # WalletSession → TransactionSigner
│   │   │   └── context.tsx     # WalletProvider + useWallet() hook
│   │   ├── hooks/
│   │   │   ├── use-balance.ts  # SWR-based balance fetching
│   │   │   └── use-send-transaction.ts  # Transaction send with loading state
│   │   ├── cluster.ts          # Cluster endpoints + RPC factory
│   │   ├── lamports.ts         # SOL/lamports conversion
│   │   ├── send-transaction.ts # Transaction build + sign + send pipeline
│   │   ├── errors.ts           # Transaction error parsing
│   │   └── explorer.ts         # Explorer URL builder + address helpers
│   └── page.tsx                # Main page
├── anchor/                     # Anchor workspace
│   └── programs/reviews/       # Proofly program (Rust)
└── codama.json                 # Codama client generation config
```

## Local Development

To test against a local validator instead of devnet:

1. **Start a local validator**

   ```bash
   solana-test-validator
   ```

2. **Deploy the program locally**

   ```bash
   solana config set --url localhost
   cd anchor
   anchor build
   anchor deploy
   cd ..
   npm run codama:js   # Regenerate client with local program ID
   ```

3. **Switch to localnet** in the app using the cluster selector in the header.

## Deploying the Program

Program ID: `H9EN3buevcZxGkbfTBwUxtM4u7JGRB1vassBSRA9MBNf`, deployed to devnet on 2 Nov 2026.

- Program: [Explorer](https://explorer.solana.com/address/H9EN3buevcZxGkbfTBwUxtM4u7JGRB1vassBSRA9MBNf?cluster=devnet)
- IDL: [`docs/idl/reviews.json`](docs/idl/reviews.json) (committed copy, identical to the on-chain IDL; refresh it after every program deploy). Also uploaded on-chain by `anchor deploy` (metadata account `ARtKEa5tCPdhkvH4rZY2U8Dnjn8TxBL33NV7RXQ6tbg7`); view it in the [Explorer's Anchor Program IDL tab](https://explorer.solana.com/address/H9EN3buevcZxGkbfTBwUxtM4u7JGRB1vassBSRA9MBNf/anchor-program?cluster=devnet). Locally, `npm run anchor-build` writes it to `anchor/target/idl/reviews.json`.
- Demo data: `npx tsx scripts/seed-demo.ts --keypair <issuer keypair outside the repo> --holder <test wallet>`; issue from a CSV with `npx tsx scripts/issue.ts` (see the header of each script).

> **Note:** `npm run setup` and `npm run anchor-build` pass `--ignore-keys` to `anchor build` so the program keeps the program ID above. Anchor 1.x otherwise generates a fresh program keypair on build if `target/deploy/reviews-keypair.json` is missing, and rewrites `declare_id!`. The steps below are for a fresh program ID only.

### Prerequisites

- [Rust](https://rustup.rs/)
- [Solana CLI](https://solana.com/docs/intro/installation)
- [Anchor](https://www.anchor-lang.com/docs/installation)

### Steps

1. **Configure Solana CLI for devnet**

   ```bash
   solana config set --url devnet
   ```

2. **Create a wallet (if needed) and fund it**

   ```bash
   solana-keygen new
   solana airdrop 2
   ```

3. **Build and deploy the program**

   ```bash
   cd anchor
   anchor build
   anchor keys sync    # Updates program ID in source
   anchor build        # Rebuild with new ID
   anchor deploy
   cd ..
   ```

4. **Regenerate the client and restart**
   ```bash
   npm run setup   # Rebuilds program and regenerates client
   npm run dev
   ```

## Testing

Tests use [LiteSVM](https://github.com/LiteSVM/litesvm), a fast lightweight Solana VM for testing.

```bash
npm run anchor-build   # Build the program first
npm run anchor-test    # Run tests
```

The tests are in `anchor/programs/reviews/src/tests.rs` and automatically use the program ID from `declare_id!`.

## Regenerating the Client

If you modify the program, regenerate the TypeScript client:

```bash
npm run setup   # Or: npm run anchor-build && npm run codama:js
```

This uses [Codama](https://github.com/codama-idl/codama) to generate a type-safe client from the Anchor IDL.

## Learn More

- [Solana Docs](https://solana.com/docs) — core concepts and guides
- [Anchor Docs](https://www.anchor-lang.com/docs/introduction) — program development framework
- [Deploying Programs](https://solana.com/docs/programs/deploying) — deployment guide
- [@solana/kit](https://github.com/anza-xyz/kit) — Solana JavaScript SDK
- [Codama](https://github.com/codama-idl/codama) — client generation from IDL

## Solana dApp Store

- **Package name:** `io.github.xpanagiotis.proofly`. It can never change.
- **Web manifest:** <https://proofly-chi-two.vercel.app/manifest.webmanifest>
- **Listing assets:** [`docs/store/`](docs/store/) holds the 512×512 icon, the 1200×600 banner and the 1080×1920 screenshots.

### Publishing path

Proofly ships as a web app inside the WebView shell of the [`solana-mobile`](https://docs.solanamobile.com/recipes/general/publishing-a-web-app) CLI. The APK loads the live site, so web-only changes need no new APK.

```bash
npx solana-mobile@latest webshell init proofly-android \
  --manifest https://proofly-chi-two.vercel.app/manifest.webmanifest \
  --url https://proofly-chi-two.vercel.app \
  --app-name Proofly \
  --application-id io.github.xpanagiotis.proofly \
  --version-code 1 --version-name 1.0.0

npx solana-mobile@latest webshell build proofly-android
```

`init` asks for the keystore's location and alias, and `build` asks for its password. It needs JDK 17+ and the Android SDK.

The signing keystore stays outside this repo, with a backup kept off the machine. Updates must be signed with the same key, so losing it blocks them. The keystore and its passwords never go in git or in `.env.example`.

Still to do:

- [ ] Build the signed release APK
- [ ] Test on a phone: wallet connection on devnet through Mobile Wallet Adapter, and the flow inside Phantom's browser
- [ ] Retake the screenshots after real reviews on a clean event
- [ ] Submit through the [publisher portal](https://publish.solanamobile.com)
- [ ] Pass Solana Mobile's review
