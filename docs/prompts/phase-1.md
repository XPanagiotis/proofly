# Φάση 1: Program (Σάββατο 31/10 – Κυριακή 1/11 μεσημέρι)

Τέσσερα υπο-βήματα. Τρέξε **`/clear` πριν από κάθε υπο-βήμα**, ώστε το Claude Code να ξεκινάει με καθαρό context. Το `CLAUDE.md` φορτώνεται ξανά μόνο του.

Ο κώδικας του Μαθήματος 8 είναι στο `~/reviews`. Για να τον βλέπει το Claude Code, δώσε `/add-dir ~/reviews`.

---

## 1α. Accounts και τα πρώτα 4 instructions

> Δώσε: «Διάβασε το docs/prompts/phase-1.md, ενότητα 1α, και ακολούθησέ την.»

Διάβασε από το `docs/spec.md` την ενότητα «On-chain program» ολόκληρη και την ενότητα «Αποτυπώματα και επαλήθευση». Διάβασε και τον κώδικα στο `~/reviews`. Κράτα ό,τι ταιριάζει με το spec και πες μου τι αλλάζει σε σχέση με αυτόν.

**Στόχος:** αντικατέστησε το `vault` με το program `reviews` στο `anchor/programs/reviews/`.
- Όλα τα **6 accounts**, με τη σειρά πεδίων και τα μεγέθη του spec.
- Τα instructions `init_issuer`, `set_claim_signer`, `create_event` και `create_session`.
- Το «event χωρίς επανάληψη»: `create_event` και `create_session` στην ίδια συναλλαγή, με session_id = 1.
- Tests επιτυχίας για κάθε instruction, και τα tests αποτυχίας 13, 18 και 19 του spec.

**Πριν γράψεις κώδικα:** δώσε μου σχέδιο και περίμενε την έγκρισή μου. Το σχέδιο περιέχει:
- τα αρχεία;
- τη σειρά δουλειάς;
- τα ονόματα των σφαλμάτων;
- πώς βγαίνουν τα bytes κάθε account, σε σύγκριση με τον πίνακα του spec.

**Program ID:**
1. Στο `anchor/`: `anchor build` χωρίς `--ignore-keys`, μετά `anchor keys sync`, μετά `anchor build`.
2. Ενημέρωσε το `Anchor.toml`.
3. **Θύμισέ μου να κάνω backup** το `target/deploy/reviews-keypair.json` έξω από το repo.

**Καθάρισμα του template:**
- Στο `codama.json`: IDL `./anchor/target/idl/reviews.json`, output `./app/generated/reviews`.
- Αφαίρεσε το vault UI και τον παλιό generated client, ώστε να περνάνε τα `npm run setup` και `npm run build`.

**Μετά από κάθε instruction:** δεν σταματάς. Commit μετά από κάθε πράσινο βήμα. **Στο τέλος του υπο-βήματος:** μία αναφορά, με τα constraints κάθε instruction στα ελληνικά, σε μία γραμμή το καθένα, τον πίνακα των tests με τους κωδικούς σφαλμάτων, και ό,τι απέκλινε από το σχέδιο. Αν κάτι αποκλίνει από το spec ή χρειάζεται απόφασή μου, σταματάς και ρωτάς.

**Τέλος:** `npm run anchor-test` πράσινο, και μετά commit.

---

## 1β. Credentials και κριτικές

> Δώσε: «/clear», μετά «Διάβασε το docs/prompts/phase-1.md, ενότητα 1β, και ακολούθησέ την.»

**Στόχος:**
- Τα instructions `issue_credential`, `write_review` και `close_review`, όπως τα ορίζει το spec.
- `issue_credential`:
  - υπογράφει ο authority **ή** ο claim signer;
  - ισχύουν το παράθυρο και το όριο;
  - μία πιστοποίηση ανά (session, holder).
- `write_review`:
  - χρειάζεται πιστοποίηση συμμετοχής για το ίδιο session;
  - η πιστοποίηση δεν είναι ανακληθείσα;
  - βαθμός 1–5;
  - όχι ο authority ή ο claim signer (`SelfReview`).
- Tests αποτυχίας: 1, 2, 3, 6, 7, 8, 9, 11, 12, 14, 15, 16, 17. Και tests επιτυχίας για κάθε instruction.
- Για το παράθυρο στα tests, χρησιμοποίησε τον έλεγχο του ρολογιού του LiteSVM (`Clock` sysvar). Μη στήνεις tests που περιμένουν πραγματικό χρόνο.

**Πρώτα:** σχέδιο, και περίμενε την έγκρισή μου. **Μετά από κάθε instruction:** δεν σταματάς, commit μετά από κάθε πράσινο βήμα. **Στο τέλος:** αναφορά όπως στο 1α. **Τέλος:** tests πράσινα, και μετά commit.

---

## 1γ. Τα instructions των Should

> Δώσε: «/clear», μετά «Διάβασε το docs/prompts/phase-1.md, ενότητα 1γ, και ακολούθησέ την.»

Γιατί τώρα: είναι λίγος κώδικας, και έτσι δεν χρειάζεται να κάνουμε upgrade το program στη μέση του demo. Το UI για αυτά έρχεται στη Φάση 3, αν προλάβουμε.

- Τα instructions `revoke_credential`, `create_topic` και `issue_expertise`.
- Tests αποτυχίας: 4, 5 και 10.
- Μην υλοποιήσεις το `update_metadata`. Είναι Could.

Σχέδιο πρώτα, commit μετά από κάθε πράσινο βήμα, και στο τέλος αναφορά όπως στο 1α.

---

## 1δ. Audit, deploy, client, scripts

> Δώσε: «/clear», μετά «Διάβασε το docs/prompts/phase-1.md, ενότητα 1δ, και ακολούθησέ την.»

1. Τρέξε τον subagent `program-auditor`.
   - Δείξε μου την αναφορά.
   - Διόρθωσε όλα τα Critical και High, και ξανατρέξε τον.
   - Χωρίς «SAFE TO DEPLOY» δεν προχωράμε.
2. **Κόστος του deploy:**
   - Υπολόγισε το κόστος από το μέγεθος του `target/deploy/reviews.so`.
   - Σύγκρινέ το με το `solana balance`.
   - Πες μου πόσο λείπει.
3. **Deploy στο devnet**, μόνο με την έγκρισή μου. Μετά γράψε το program ID και το link στον Explorer στο `README.md`.
4. Τρέξε `npm run codama:js` και έλεγξε ότι ο client στο `app/generated/reviews` έχει το σωστό program ID.
5. Γράψε το `scripts/issue.ts` (spec, ροή Γ):
   - είσοδος ένα CSV με διευθύνσεις → `issue_credential` για κάθε μία;
   - 0,01 devnet SOL σε κάθε νέο κάτοχο;
   - το keypair του εκδότη από path που δίνεται ως όρισμα, ποτέ από μέσα στο repo;
   - το script δεν το διαβάζει ποτέ το Claude Code.
6. Γράψε το `scripts/seed-demo.ts`:
   - ένας εκδότης;
   - ένα event με επανάληψη και δύο sessions;
   - ένα event χωρίς επανάληψη;
   - παράθυρα από τώρα έως +24 ώρες;
   - μία πιστοποίηση σε ένα test wallet.

   Τρέξ' το στο devnet, με την έγκρισή μου.
7. **Κλείσιμο:**
   - Τρέξε τον `spec-checker` για τη Φάση 1.
   - Γράψε το `docs/lessons/phase-1.md`, με κάθε constraint σε μία γραμμή.
   - Κάνε commit.

## Τελειώνει όταν

- Όλα τα tests είναι πράσινα, μαζί με τα 19 tests αποτυχίας.
- Το program είναι στο devnet.
- Το `seed-demo.ts` έφτιαξε στο devnet εκδότη, event, session και πιστοποίηση.
