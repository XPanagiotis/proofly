# Φάση 2: Server και βασικές οθόνες

> Τρέξε `/clear` πριν από κάθε υπο-βήμα.

Διάβασε από το `docs/spec.md` τις ενότητες «Off-chain server», «Αποτυπώματα και επαλήθευση», «Frontend», «Ροές χρήστη» (Β, Δ, Ε) και «Μη λειτουργικές απαιτήσεις». Πριν γράψεις κώδικα για το Supabase, το Next.js ή το QR, έλεγξε τα επίσημα docs ή τα types στο `node_modules` για τις εκδόσεις που έχουμε.

## Τι υπάρχει ήδη από τη Φάση 1

- `app/lib/hash.ts` με `metadataHash`, `reviewHash` και 5 tests (`npm test`, NFC/NFD, σύγκριση με `sha256sum`). Δεν ξαναγράφεται.
- Το program στο devnet, ο client του Codama, και τα scripts `issue.ts` και `seed-demo.ts`, με τους ελέγχους του `scripts/lib.ts`: μόνο devnet (hostname), keypair έξω από το repo, URL με κρυμμένο api-key.
- Seed στο devnet: εκδότης «Proofly Demo Issuer» (authority `9Gz4…fdAB`, keypair `proofly-issuer.json`), δύο events, τρία sessions. Οι περιγραφές μένουν αυτούσιες στο `scripts/seed-data.json`. Τα παράθυρα κλείνουν Πέμπτη 5/11 στις 19:46 ώρα Ελλάδας.

## Γενικοί κανόνες της φάσης

- **Νέα scripts** περνάνε από τους ίδιους ελέγχους του `scripts/lib.ts`: μόνο devnet, keypair έξω από το repo.
- **`--env-file`:** ό,τι χρειάζεται το `.env.local` (π.χ. `npx tsx --env-file=.env.local …`) το τρέχει ο Pana, στο δικό του τερματικό. Το Claude Code δεν το τρέχει (deny στο `.claude/settings.json`).
- **`server-only`:** μπαίνει μόνο σε αρχεία που συνδυάζουν secrets με runtime του Next (`app/lib/server/clients.ts` και τα route handlers). Οι καθαρές συναρτήσεις που τεστάρουμε, το `check-db.ts` και τα scripts δεν φορτώνουν κανένα αρχείο με `server-only`, γιατί σκάει έξω από το Next (tsx, `npm test`).
- **Μεταβλητές περιβάλλοντος:** ελέγχονται όταν ζητηθούν (lazy), όχι κατά το import, ώστε το `next build` να περνάει όσο λείπουν secrets.
- **Tests:** η λογική κάθε route ζει σε καθαρές συναρτήσεις στο `app/lib/server/`, και τα tests τρέχουν με `npm test`, χωρίς δίκτυο.
- **Μόνο devnet** στον browser και στον server.

## 2α. Βάση, σύνδεση με devnet, έλεγχος του seed

**Supabase** (`supabase/migrations/0001_init.sql`, το τρέχει ο Pana στο SQL Editor):
- Πίνακες `meta`, `photos`, `reviews`, `claims` και `auth_nonces`, όπως στο spec, ενότητα «Δεδομένα», με τις προσθήκες της (`content_hash` σε `reviews` και `photos`, `claims.id`, μοναδικό (owner, content_hash, position)).
- RLS (Row Level Security) σε όλους τους πίνακες, χωρίς policies.
- Bucket `photos` στο Storage: δημόσιο για ανάγνωση, ≤ 2 MB, JPEG ή WebP.

**Server modules** (χωρίς `server-only`, εκτός από το `clients.ts`):
- `app/lib/server/env.ts`: lazy ανάγνωση και έλεγχος μεταβλητών.
- `app/lib/server/supabase.ts`: factory του Supabase client με το secret key.
- `app/lib/server/rpc.ts`: factory του RPC του server. Ίδιος έλεγχος με τα scripts (το hostname περιέχει `devnet`), κανένα log του URL με το api-key.
- `app/lib/server/clients.ts` (**`server-only`**): lazy singletons για Supabase και RPC, για τα route handlers.
- Οι έλεγχοι devnet και η απόκρυψη του URL γίνονται ένα κοινό module για scripts, browser και server.

**`scripts/check-db.ts`:** ελέγχει τις στήλες κάθε πίνακα, γράφει και σβήνει μια γραμμή, ανεβάζει και σβήνει ένα μικρό αρχείο στο bucket. Το τρέχει ο Pana με `--env-file`.

**Browser μόνο σε devnet:** το `NEXT_PUBLIC_RPC_URL` και το `NEXT_PUBLIC_CLUSTER` συνδέονται στο `solana-client.ts` και στο `cluster-context.tsx`, και το `ClusterSelect` φεύγει.

**Test του seed:** οι περιγραφές του `seed-data.json` δίνουν ακριβώς τα `metadata_hash` των accounts στο devnet. Τα hex διαβάζονται μία φορά από το devnet και μπαίνουν στο test ως σταθερές.

Τα κλειδιά τα βάζει ο Pana στο `.env.local`. Το Claude Code του λέει μόνο ποια χρειάζονται.

## 2β. API και scripts του εκδότη

- `/api/auth`: Sign In With Solana (SIWS), με nonce μίας χρήσης (πίνακας `auth_nonces`, λήξη 5 λεπτών) και cookie 8 ωρών.
- `/api/index`: δεδομένα από το blockchain, με cache 10 δευτερολέπτων.
- `/api/meta/:account`
- `/api/reviews`: idempotent, με τον κανόνα του `content_hash` (spec, «Δεδομένα»).
- `/api/sessions/:session/qr`
- `/api/claim`:
  - κωδικός HMAC (Hash-based Message Authentication Code) σε διάστημα 30 δευτερολέπτων, που ισχύει έως 60;
  - rate limit ανά IP και ανά wallet;
  - ουρά για τις συναλλαγές;
  - top-up μόνο αν το wallet έχει λιγότερο από 0,005 SOL, και μία φορά ανά wallet.

**Ο claim signer:**
- Είναι νέο keypair, που φτιάχνει ο Pana με `solana-keygen` **έξω από το repo**, γεμισμένο με 2 SOL.
- Μπαίνει στο `.env.local` και στο Vercel.
- Αν το υπόλοιπό του πέσει κάτω από 0,5 SOL, τα claims σταματάνε.

**Scripts του εκδότη** (μέχρι να υπάρξει το dashboard της Φάσης 3):
- `scripts/set-claim-signer.ts --keypair <path> --signer <pubkey> | --none`: στέλνει `set_claim_signer` και τυπώνει τον claim signer πριν και μετά.
- `scripts/upload-meta.ts --keypair <path> --app-url <url>`: κάνει SIWS με το keypair και στέλνει `POST /api/meta/:account` για κάθε event και session του `seed-data.json`, και για την κενή περιγραφή.
- `scripts/show-qr.ts --keypair <path> --session <addr> --app-url <url>`: κάνει SIWS, ζητάει κάθε 30 δευτερόλεπτα τον κωδικό από το πραγματικό `/api/sessions/:session/qr` και τυπώνει το QR στο terminal. Δεν διαβάζει το `QR_SECRET`.
- Το SIWS με keypair είναι μία κοινή συνάρτηση στο `scripts/lib.ts`.

Κάθε route handler χρειάζεται ένα test για το πιο σημαντικό σενάριο αποτυχίας του.

### Σημειώσεις για το σχέδιο του 2β

- **SIWS:** το μήνυμα το φτιάχνει μία κοινή συνάρτηση για browser και scripts, όπως το `hash.ts`, με domain που ελέγχει ο server.
- **Cookie 8 ωρών:** πώς υπογράφεται (νέο server-only secret στο `.env.example` ή πίνακας) αποφασίζεται στο σχέδιο του 2β.
- **Ουρά:** ένα advisory lock μέσω supabase-js δεν κρατάει από το ένα HTTP request στο άλλο. Για το demo αρκούν ουρά ανά instance και retry στο 429. Κανένα νέο πακέτο για Postgres.
- **Rate limit:** σε αίθουσα με κοινό Wi-Fi όλοι βγαίνουν με την ίδια δημόσια IP. Χαλαρό όριο ανά IP (τουλάχιστον όσο το `max_participants`), αυστηρό όριο ανά wallet.
- **URL του QR:** πρέπει να δείχνει και ποιο session αφορά (π.χ. `/c/<session>.<κωδικός>`). Αποφασίζεται στο σχέδιο του 2β.

## 2γ. Οθόνες

Explore, Event, Session, φόρμα κριτικής, πάνελ επαλήθευσης, προφίλ και claim, με «Open in Phantom». Το UI είναι στα αγγλικά και σχεδιασμένο πρώτα για κινητό. Ως οπτικό οδηγό χρησιμοποίησε το prototype.

Η επαλήθευση διαβάζει κατευθείαν από το RPC, όχι από το cache. Το πάνελ επαλήθευσης ξαναϋπολογίζει και τα `metadata_hash` του seed στον browser: αυτό είναι και το test του `hash.ts` σε browser.

## Δοκιμή του κύκλου

- **Στο production URL** (`proofly-chi-two.vercel.app`). Τα preview URLs του Vercel έχουν Deployment Protection, και το Phantom δεν τα ανοίγει χωρίς login. Οι μεταβλητές `NEXT_PUBLIC_*` μπαίνουν στο Vercel πριν από το build.
- Το wallet του κινητού είναι διαφορετικό από τον authority και τον claim signer (αλλιώς `SelfReview`).
- **Κωδικός 60 δευτερολέπτων:** μέτρα πόσο παίρνει από το σκανάρισμα μέχρι το «Claim» μέσα στο Phantom. Αν ξεπερνάει το λεπτό, σταμάτα και πρότεινε λύση στον Pana πριν αλλάξεις κάτι.
- Αν οι δοκιμές πάνε πέρα από την Πέμπτη 5/11 στις 19:46 ώρα Ελλάδας, χρειάζεται νέο session στο event 1 (μόνο αυτό έχει επανάληψη).

## Τελειώνει όταν

Ο πλήρης κύκλος δουλεύει από κινητό, μέσα στον browser του Phantom, στο devnet: QR → claim → κριτική → επαλήθευση.

Στο τέλος: `spec-checker`, το `docs/lessons/phase-2.md`, και commit.
