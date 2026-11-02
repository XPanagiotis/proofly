# Φάση 0: Setup

> Δώσε στο Claude Code: «Διάβασε το docs/prompts/phase-0.md και ακολούθησέ το.»

Διάβασε το `CLAUDE.md` και, από το `docs/spec.md`, τις ενότητες «Tech stack» και «Building roadmap». Είμαστε στη **Φάση 0**. Σε αυτή τη φάση **δεν αλλάζεις κώδικα** του program ή του UI.

## Βήματα

1. **Εκδόσεις.** Τρέξε:
   - `solana --version`
   - `anchor --version`
   - `rustc --version`
   - `node --version`
   - `solana config get`

   Το anchor-cli πρέπει να είναι 1.1.2, όπως το `anchor-lang` του template, και το cluster πρέπει να είναι devnet. Αν κάτι διαφέρει, πες μου τι και γιατί μετράει. Μην αλλάξεις τίποτα μόνος σου.
2. **`.gitignore`.** Πρέπει να έχει:
   - `.env*`, και από κάτω την εξαίρεση `!.env.example`
   - `*-keypair.json`
   - `id.json`
   - `/anchor/target/`

   Πρόσθεσε ό,τι λείπει και δείξε μου τη διαφορά.
3. **Build.** Τρέξε `npm run setup`, μετά `npm run build`. Αν κάτι αποτύχει, εξήγησέ μου την αιτία πριν διορθώσεις.
   - Πρόσθεσε στο `.prettierignore` τα `docs/`, `CLAUDE.md` και `.claude/`. Είναι δικά μας κείμενα και δεν θέλουμε να τα αλλάζει ο formatter.
4. **Τοπική δοκιμή.** Πες μου να τρέξω εγώ `npm run dev` σε άλλο τερματικό και να ανοίξω το http://localhost:3000 στον browser των Windows. Η δοκιμή περνάει αν συνδέεται το Phantom σε devnet.
5. **Git.** Το template έχει κάνει ήδη `git init`.
   - Δείξε μου το `git status` και επιβεβαίωσε ότι δεν υπάρχει πουθενά keypair ή `.env`.
   - Μετά κάνε commit: «chore: Proofly setup kit».
6. **GitHub.**
   - Εξήγησέ μου σε 3 γραμμές τις επιλογές για σύνδεση του repo (`gh auth login` ή SSH key) και διάλεξε την πιο απλή.
   - Βοήθησέ με να φτιάξω **private** repo με όνομα `proofly`.
   - Πριν το push, ξανατρέξε `git ls-files | grep -Ei "keypair|id\.json|\.env"`. Πρέπει να βγάλει μόνο το `.env.example`.
   - Το push το εγκρίνω εγώ.
7. **Vercel.** Γράψε μου τα βήματα για το import:
   - Add New → Project → το repo `proofly`.
   - Root Directory: η ρίζα του repo. Framework: Next.js.
   - Environment Variables: προς το παρόν μόνο `NEXT_PUBLIC_CLUSTER` και `NEXT_PUBLIC_RPC_URL`, από το `.env.example`.

   Τα βήματα τα κάνω εγώ στον browser.
8. **Devnet SOL.** Τρέξε `solana balance` και πες μου πόσο λείπει μέχρι τα 5–6 SOL που χρειαζόμαστε συνολικά. Θύμισέ μου το https://faucet.solana.com.
9. **Κλείσιμο.**
   - Τρέξε τον subagent `spec-checker` για τη Φάση 0.
   - Γράψε το `docs/lessons/phase-0.md` (σύνοψη, γλωσσάρι, τι στήθηκε).
   - Κάνε commit.

## Τελειώνει όταν

- Το template τρέχει τοπικά και συνδέεται το Phantom.
- Το `anchor build` περνάει.
- Υπάρχει ένα πρώτο deploy στο Vercel, με ζωντανό link.
- Το repo είναι στο GitHub χωρίς κανένα μυστικό.
