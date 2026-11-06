# Proofly brand: "Signal"

Chosen by Pana on 4 Nov 2026 (direction B of three). Dark by default, with a light theme; crypto-native, calm.
One accent for actions (violet), one for proof (cyan). Everything that comes from the chain
(addresses, hashes, signatures, counters, labels) is set in mono. This file replaces the
prototype's colors and fonts. Layout and behaviour still follow `docs/spec.md` and the prototype.

## Logo

Mark (use exactly this SVG; 32×32 viewBox, scale freely):

```svg
<svg width="32" height="32" viewBox="0 0 32 32" role="img" aria-label="Proofly">
  <rect x="2" y="2" width="28" height="28" rx="8" fill="none" stroke="var(--accent)" stroke-width="1.8"/>
  <path d="M11 23V9h6.2a4.4 4.4 0 0 1 0 8.8H11" fill="none" stroke="var(--text)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="22.5" cy="22.5" r="2.6" fill="var(--verified)"/>
</svg>
```

- Wordmark: `proofly`, lowercase, Sora 600, letter-spacing -0.01em, 19px in the header, 10px right of the mark.
- Favicon / app icon: the mark on `#08080D`, with the dark values, in every theme.
- The cyan dot means "verified on-chain". Use cyan only for things that were actually checked.

## Themes

**Dark is the default.** A sun/moon button in the header switches to light; the choice stays after a reload (`next-themes`, in `localStorage`), and an inline script sets it before the first paint. Every color comes from a token: no hex in components or SVG (`var(--…)` or `currentColor`). `app/lib/contrast.test.ts` checks every text and background pair below in both themes: text at least 4.5:1, icons and stars at least 3:1.

**Always dark, in any theme:** the QR screen, for the projector, and the OG image, for the link preview. The QR tile (`--qr-light` `#F3F2F8`, `--qr-dark` `#08080D`) never changes.

## Color tokens: dark (default, `color-scheme: dark`)

| Token | Value | Use |
| --- | --- | --- |
| `--bg` | `#08080D` | Page background |
| `--surface` | `#111118` | Cards, tiles, wallet button |
| `--surface-sunken` | `#0B0B11` | Verify panel, code-like areas |
| `--line` | `#22222F` | Card borders, dividers |
| `--line-strong` | `#2A2A3E` | Button and chip borders |
| `--text` | `#F3F2F8` | Primary text |
| `--text-body` | `#DEDCEA` | Review text |
| `--text-muted` | `#A8A6BD` | Secondary text, labels |
| `--text-faint` | `#8E8BA6` | Short addresses and hashes on sunken areas |
| `--accent` | `#9A7CFF` | Primary buttons, mark outline |
| `--on-accent` | `#0D0820` | Text on accent |
| `--accent-soft-bg` / `-line` / `-text` | `#16122A` / `#3A3160` / `#C9C2FF` | Event-kind chip, selected filters; `-text` for every link (`Explorer ↗`, `Issuer ↗`, Sign out, text links, ghost buttons). The Back link is the exception: `--text-muted` |
| `--verified` | `#43E5D2` | ✓ icons, DEVNET dot, "5/5 PASS", "✓ ON". Never links |
| `--verified-bg` / `-line` / `-text` | `#0C1817` / `#1F3A38` / `#BFF6EF` | Verified chips and fingerprint badge |
| `--warn` | `#F5C45B` | Stars, ⚠ (e.g. "Revoked after this review was written") |
| `--warn-bg` / `-line` / `-text` | `#1F190A` / `#4A3A12` / `#FBE3A6` | Warning boxes |
| `--error` | `#FF7A7A` | ✗ icons |
| `--error-bg` / `-line` / `-text` | `#230E11` / `#4E1E22` / `#FFC2C2` | Error boxes (program errors, failed checks) |

All text pairs above pass WCAG AA (4.5:1) on their backgrounds.

## Color tokens: light (`color-scheme: light`)

Same uses as the dark table.

| Token | Value |
| --- | --- |
| `--bg` | `#FAFAFC` |
| `--surface` | `#FFFFFF` |
| `--surface-sunken` | `#F3F2F8` |
| `--line` | `#E4E3EC` |
| `--line-strong` | `#D3D1DF` |
| `--text` | `#121119` |
| `--text-body` | `#2A2838` |
| `--text-muted` | `#5E5B72` |
| `--text-faint` | `#6E6A85` |
| `--accent` | `#6B4EE6` |
| `--on-accent` | `#FFFFFF` |
| `--accent-soft-bg` | `#F0ECFF` |
| `--accent-soft-line` | `#D8CFFF` |
| `--accent-soft-text` | `#5A3ED4` |
| `--verified` | `#0B7A70` |
| `--verified-bg` | `#E6F6F4` |
| `--verified-line` | `#B4E2DC` |
| `--verified-text` | `#0A5E57` |
| `--warn` | `#B07410` |
| `--warn-bg` | `#FFF6E0` |
| `--warn-line` | `#F0D9A6` |
| `--warn-text` | `#7A4E00` |
| `--error` | `#C43D3D` |
| `--error-bg` | `#FDECEC` |
| `--error-line` | `#F3C4C4` |
| `--error-text` | `#8E2323` |

`--warn` is below 4.5:1 on `--warn-bg` in light, so on that background text uses `--warn-text`; `--warn` stays for ⚠ and stars.

## Type

- UI: **Sora** 400 / 500 / 600 / 700, via `next/font/google`.
- Data: **DM Mono** 400 / 500, via `next/font/google`: addresses, hashes, signatures, counts, uppercase labels, the verify panel.
- Scale: h1 28px / 1.12 / 600 / -0.025em · h2 16px / 600 · body 15px / 1.55 · small 13px · label 10–11px mono, uppercase, letter-spacing 0.06em.
- Display (only the hero of Explore): 54px on desktop, 32px on mobile, line-height 1.05, weight 600, letter-spacing -0.03em.

## Shape and spacing

- Radius: chips 6px · stat tiles 10px · buttons and wallet button 12px / 10px · cards 14px.
- 1px borders. No shadows, no gradients, no glow, no glass blur.
- Touch targets at least 44px high (the wallet button is 40px tall plus padding of the header row; buttons are 52px).
- Icons: inline stroke SVG (2–2.4px stroke, round caps). No emoji as icons.

## Layout (responsive, not a phone column on desktop)

- **Mobile (< 768px):** one column, padding 18px, vertical gap 16px.
- **Tablet (768–1023px):** content max 720px, centered. Explore cards in 2 columns.
- **Desktop (≥ 1024px):** header and page container max 1200px, centered, padding 32px.
  - **Explore:** hero (phrase, two buttons, chain card), How it works, Live on devnet, then event cards in a 3-column grid (mockups: `docs/design/Main.dc.html`, `explore-mobile.dc.html`). The sizes of its own sections follow the mockups: tiles 30px in 4 columns on desktop, Events heading 22px / 19px, claim chip 10px on a phone.
  - **Event and Session pages:** a hero across the full width (kind chips, title, description, fingerprint badge, a row of stat tiles). Below it, two columns: `grid-template-columns: 340px minmax(0, 1fr)`, gap 32px. Left: sessions as selectable rows (label, average, review count), the review gate / "Write a review", Withdraw. Right: the reviews, each card with its verify panel. The left column is sticky (below the header) on desktop only.
  - **Profile:** the same two columns. Left: wallet address and credentials grouped by issuer. Right: the wallet's reviews.
  - **Review form and Claim page:** focused tasks, one centered card, max 560px.
- Stat tiles in the hero: average rating, reviews, and for a session `claimed / max`.

## Components

- **Header:** mark + wordmark on the left. On the right, `● DEVNET` (DM Mono 11px, `--verified`) and the wallet button (DM Mono 12px, `--surface`, `--line-strong` border, radius 10px, short address like `FzKW…qMiH`). Bottom border `--line`.
- **Menu:** DM Mono uppercase, `--text-muted`. The current page is `--text` with a 2px `--text` underline, never violet.
- **Back link:** DM Mono 12px uppercase, `--text-muted`, hover `--text`, e.g. `← SOLANA BUILDERS MEETUP`.
- **Chips:** DM Mono 11px uppercase, radius 6px, padding 3px 7px. Neutral (`--line-strong` border, `--text-muted`), accent-soft (event kind), verified (`✓ PARTICIPANT`, `✓ HASH`).
- **Fingerprint badge:** verified-bg/line, ✓ + "Description fingerprint matches" + short hash on the right in mono.
- **Stat tiles:** 3-column grid, `--surface`, `--line` border, radius 10px; label mono 10px uppercase muted; value Sora 22px 600 with a small muted suffix (`/ 5`, `/ 200`).
- **Primary button:** `--accent` background, `--on-accent` text, Sora 600 15px, height 52px, radius 12px, full width on mobile. Disabled: `--surface` background, `--text-muted` text, `--line` border.
- **Secondary button:** `--surface` background, `--line-strong` border, `--text`. Withdraw is a secondary button.
- **Danger button:** `--error-bg` background, `--error-line` border, `--error-text`. Only for the confirm step of an action that cannot be undone ("Yes, withdraw", the Remove confirm in `/admin`).
- **Review card:** `--surface`, `--line` border, radius 14px. Author address mono 13px, stars in `--warn`, body 15px in `--text-body`, chips row, date mono 11px muted on the right. Withdraw (author only) as a secondary button.
- **Verify panel:** inside the card, `--surface-sunken`, top border `--line`, DM Mono 12px. Header row `VERIFY · READ FROM RPC` (muted, 11px) and `5/5 PASS` (`--verified`). Each row: icon (✓ `--verified`, ⚠ `--warn`, ✗ `--error`), the step in lower case, short address on the right in `--text-faint`. Last row: `explorer.solana.com ↗` link in `--accent-soft-text`.
- **Claim success and QR screen:** sizes follow `docs/design/claim-success.dc.html` and `qr-stage.dc.html`, including their own larger type and 44px stage buttons. The QR screen's counter comes from the server, so it and its `+1` stay neutral.
- **Skeletons:** while data loads, outlines in `--surface` and `--line` with a slow opacity pulse (off with `prefers-reduced-motion`). Never a value, a gradient or cyan.
- **Claim page:** same tokens. The 3 steps as numbered mono labels; "Open in Phantom" is a primary button (a link the user taps).

## Don'ts

- No gradients, glows, neon shadows or glassmorphism.
- No Solana logo or Solana brand colors as Proofly's brand.
- Don't use cyan for anything that was not verified (links included: they are `--accent-soft-text`); don't use violet for status.
- Changed by Pana on 6 Nov 2026: light theme next to the dark default; the "P" of the mark is `--text`.
- Changed by Pana on 6 Nov 2026: display size for the Explore hero; the current page in the menu is underlined in `--text`.
- Changed by Pana on 5 Nov 2026 (3γ): links moved from `--verified` to `--accent-soft-text`; the Back link is `--text-muted`; Withdraw is a secondary button.
