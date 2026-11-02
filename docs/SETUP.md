# Setup του Proofly (Φάση 0, Παρασκευή 30/10 βράδυ)

Όλες οι εντολές τρέχουν **στο τερματικό του Ubuntu (WSL)**, με prompt `xenos@…:~$`. Καμία δεν τρέχει στο PowerShell.

## 1. Claude Code στο WSL

Αν το έχεις ήδη εγκαταστήσει, πήγαινε στο βήμα 2.

```bash
curl -fsSL https://claude.ai/install.sh | bash
claude --version
```

Τη σύνδεση στον λογαριασμό σου την κάνεις την πρώτη φορά που θα τρέξεις `claude`, στο βήμα 4. Αν δεν ανοίξει μόνος του ο browser, αντέγραψε το link που τυπώνει.

## 2. Το project από το επίσημο template

```bash
cd ~
npx -y create-solana-dapp@latest proofly -t solana-foundation/templates/kit/nextjs-anchor
cd ~/proofly
```

Η εντολή κατεβάζει το template, εγκαθιστά τα πακέτα και κάνει `git init`.

## 3. Το kit μέσα στο project

Κατέβασε το `proofly-setup-kit.zip` στα Downloads των Windows. Μετά:

```bash
sudo apt-get install -y unzip            # μόνο αν λείπει
ls /mnt/c/Users/                         # δες το όνομα χρήστη σου στα Windows
unzip -o /mnt/c/Users/ΟΝΟΜΑ/Downloads/proofly-setup-kit.zip -d /tmp/kit
cp -r /tmp/kit/proofly-setup-kit/. ~/proofly/
ls -a ~/proofly                          # πρέπει να δεις CLAUDE.md, .claude, docs, .env.example
```

## 4. Το επίσημο skill του Solana Foundation

```bash
git clone --depth 1 https://github.com/solana-foundation/solana-dev-skill /tmp/solana-dev-skill
cd ~/proofly && /tmp/solana-dev-skill/install.sh --project
```

Το skill μπαίνει στο `.claude/skills/solana-dev`. Είναι μόνο αρχεία markdown, χωρίς κώδικα που εκτελείται.

## 5. Ξεκίνα το Claude Code

```bash
cd ~/proofly
claude
```

1. Στην ερώτηση αν εμπιστεύεσαι τον φάκελο, απάντησε ναι. Χωρίς αυτό δεν ενεργοποιούνται οι κανόνες του `.claude/settings.json`.
2. Γράψε `/permissions` και δες ότι φαίνονται οι κανόνες deny για τα keypairs και το `.env`.
3. Ρώτα «Ποιους subagents και ποια skills βλέπεις σε αυτό το project;». Πρέπει να απαντήσει `program-auditor`, `spec-checker` και `solana-dev`.
4. Μετά δώσε: **«Διάβασε το docs/prompts/phase-0.md και ακολούθησέ το.»**

## 6. Παράλληλα: devnet SOL

```bash
solana address
solana balance
```

Θέλουμε περίπου 5–6 SOL συνολικά, από τα οποία περίπου 3 είναι για το deploy. Μάζευέ τα σιγά σιγά από το https://faucet.solana.com: αν συνδεθείς με GitHub, παίρνεις περισσότερα.

## Κανόνες που δεν σπάνε ποτέ

- Το `~/.config/solana/id.json` είναι το κλειδί σου για τα deploys και το upgrade authority του program. Δεν ανεβαίνει πουθενά, δεν μπαίνει σε chat και δεν το διαβάζει το Claude Code.
- Τα κλειδιά API (Helius, Supabase) τα γράφεις **εσύ** στο `.env.local`. Δεν τα επικολλάς σε κανένα chat.
- Πριν από κάθε push: `git ls-files | grep -Ei "keypair|id\.json|\.env"`. Πρέπει να βγάζει μόνο το `.env.example`.
