# Φάση 0: Setup — τι μάθαμε

## Σύνοψη

Στήσαμε το έδαφος πριν γράψουμε κώδικα. Το repo ξεκινά από το επίσημο template `solana-foundation/templates/kit/nextjs-anchor`: μια εφαρμογή Next.js με σύνδεση wallet και ένα παράδειγμα Anchor program (`vault`). Στη Φάση 0 **δεν αλλάξαμε** κώδικα του program ή του UI. Ελέγξαμε τις εκδόσεις, κλειδώσαμε τα μυστικά έξω από το git, χτίσαμε, δοκιμάσαμε το Phantom τοπικά, ανεβάσαμε το repo στο GitHub (private) και κάναμε το πρώτο deploy στο Vercel.

Ζωντανό link: https://proofly-chi-two.vercel.app (ανοίγει και από κινητό χωρίς login).

## Τι στήθηκε

| Κομμάτι | Κατάσταση |
| --- | --- |
| Εργαλεία στο WSL | solana-cli 3.1.10, anchor-cli 1.1.2, rustc 1.99.1, node 24.10.0 |
| Solana CLI | cluster: devnet, υπόλοιπο 5 SOL |
| `.gitignore` | `.env*` με εξαίρεση `!.env.example`, `*-keypair.json`, `id.json`, `/anchor/target/` |
| `.prettierignore` | `docs/`, `CLAUDE.md`, `.claude/` (ο formatter δεν αγγίζει τα κείμενά μας) |
| Build | `npm run setup` (anchor build + Codama client) και `npm run build` περνούν |
| Τοπική δοκιμή | `npm run dev` → http://localhost:3000, το Phantom συνδέεται σε devnet |
| GitHub | private repo `XPanagiotis/proofly`, χωρίς κανένα keypair ή `.env` |
| Vercel | πρώτο deploy, μόνο `NEXT_PUBLIC_CLUSTER` και `NEXT_PUBLIC_RPC_URL` |
| Claude Code | `CLAUDE.md`, skill `solana-dev`, subagents `program-auditor` και `spec-checker`, `settings.json` που απαγορεύει την ανάγνωση κλειδιών |

## Γλωσσάρι

| Όρος | Τι σημαίνει |
| --- | --- |
| **Devnet** | Το δημόσιο δίκτυο δοκιμών της Solana. Ίδιοι κανόνες με το mainnet, αλλά το SOL είναι δωρεάν από το faucet και δεν έχει αξία. Σαν πρόβα με ψεύτικα χρήματα σε αληθινό θέατρο. |
| **RPC** (Remote Procedure Call) | Ο «υπάλληλος γκισέ» του δικτύου: η διεύθυνση από την οποία η εφαρμογή διαβάζει δεδομένα και στέλνει συναλλαγές. Το `NEXT_PUBLIC_RPC_URL` το βλέπει ο browser· το `RPC_URL` (Helius) θα μείνει μόνο στον server. |
| **Keypair** | Ζεύγος δημόσιου και ιδιωτικού κλειδιού. Το δημόσιο είναι η διεύθυνση· το ιδιωτικό υπογράφει. Όποιος έχει το αρχείο `*-keypair.json` ελέγχει τον λογαριασμό. |
| **`id.json`** | Το προσωπικό keypair του Solana CLI (`~/.config/solana/id.json`). Πληρώνει τα deploys και είναι το upgrade authority του program. Δεν μπαίνει ποτέ σε git. |
| **Program ID** | Η διεύθυνση του program στο δίκτυο. Βγαίνει από το `target/deploy/reviews-keypair.json` και γράφεται στο `declare_id!`. Αν χαθεί το keypair, χάνεται και η δυνατότητα να ξαναχρησιμοποιηθεί αυτή η διεύθυνση. |
| **Anchor** | Framework σε Rust για Solana programs. Γράφεις τους κανόνες ως constraints πάνω στα accounts και το Anchor παράγει τους ελέγχους. |
| **IDL** (Interface Definition Language) | Ένα JSON που περιγράφει τα instructions και τα accounts του program. Το παράγει το `anchor build`. |
| **Codama** | Εργαλείο που διαβάζει το IDL και γράφει έτοιμο TypeScript client (`app/generated/`). Δεν το διορθώνουμε με το χέρι· το ξαναπαράγουμε. |
| **Wallet Standard** | Κοινός τρόπος με τον οποίο η εφαρμογή βρίσκει και μιλά με wallets όπως το Phantom, χωρίς ειδικό κώδικα για το καθένα. |
| **`NEXT_PUBLIC_*`** | Μεταβλητές περιβάλλοντος που το Next.js στέλνει στον browser. Ό,τι έχει αυτό το πρόθεμα είναι δημόσιο· τα μυστικά δεν το έχουν ποτέ. |
| **Faucet** | Η «βρύση» που δίνει δωρεάν devnet SOL: https://faucet.solana.com |
| **Subagent** | Ξεχωριστός βοηθός του Claude Code με περιορισμένα εργαλεία. Ο `spec-checker` ελέγχει την υλοποίηση απέναντι στο spec· ο `program-auditor` ελέγχει την ασφάλεια του program. Και οι δύο μόνο διαβάζουν. |

## Κανόνες που ισχύουν από εδώ και πέρα (μία γραμμή ο καθένας)

- Κανένα keypair, `id.json` ή `.env*` (εκτός από `.env.example`) δεν διαβάζεται, δεν αντιγράφεται και δεν μπαίνει σε git.
- Πριν από κάθε push: `git ls-files | grep -Ei "keypair|id\.json|\.env"` πρέπει να βγάζει μόνο το `.env.example`.
- Push, deploy, μεταφορές SOL και `solana-keygen` γίνονται μόνο με έγκριση του Pana.
- Μόνο οι μεταβλητές `NEXT_PUBLIC_*` φτάνουν στον browser· τα server secrets μπαίνουν στο Vercel στη Φάση 2.
- Οι εκδόσεις του template είναι κλειδωμένες (anchor-lang 1.1.2, litesvm 0.16, `@solana/kit` ^6.3, Next 16.4.x, `@codama/renderers-js` 1.7.1).
- Το `app/generated/` δεν αλλάζει με το χέρι· μετά από κάθε αλλαγή στο program τρέχει `npm run codama:js`.
- Την πρώτη φορά στη Φάση 1: `anchor build` χωρίς `--ignore-keys` → `anchor keys sync` → `anchor build`, και μετά backup του `reviews-keypair.json` έξω από το repo.

## Για τη Φάση 1

- Το `vault` του template αντικαθίσταται από το program `reviews`.
- Υπόλοιπο devnet SOL: 5 από τα 5–6 που χρειάζονται συνολικά.
