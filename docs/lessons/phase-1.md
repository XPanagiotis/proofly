# Φάση 1: Program — τι μάθαμε

## Σύνοψη

Γράψαμε το Anchor program `reviews`, που αντικατέστησε το `vault` του template. Έχει 6 είδη accounts και 10 instructions: τα 7 Must και τα 3 Should. Το `update_metadata` (Could) μένει εκτός. Κάθε κανόνας του demo ζει μέσα στο program, ώστε να μην τον παρακάμπτει ούτε ένας χακαρισμένος server.

Τα 59 tests σε Rust με LiteSVM είναι πράσινα, και ανάμεσά τους τα 19 tests αποτυχίας του spec. Καθένα από αυτά ελέγχει το ακριβές error code. Ο `program-auditor` έδωσε **SAFE TO DEPLOY**, χωρίς κανένα Critical, High ή Medium.

Το program είναι ζωντανό στο devnet: [`H9EN3buevcZxGkbfTBwUxtM4u7JGRB1vassBSRA9MBNf`](https://explorer.solana.com/address/H9EN3buevcZxGkbfTBwUxtM4u7JGRB1vassBSRA9MBNf?cluster=devnet). Το `seed-demo.ts` έφτιαξε εκεί εκδότη, δύο events, τρία sessions και μία πιστοποίηση.

## Γλωσσάρι

| Όρος | Τι σημαίνει |
| --- | --- |
| **Account** | Ένα «συρτάρι» δεδομένων στο blockchain, με διεύθυνση και ιδιοκτήτη (owner). Μόνο το program-ιδιοκτήτης αλλάζει τα δεδομένα του. Κάθε στοιχείο μας (Issuer, Event, Session, Topic, Credential, Review) είναι ένα account. |
| **PDA** (Program Derived Address) | Διεύθυνση που υπολογίζεται από σταθερές λέξεις και τιμές (seeds) και το program ID. Δεν έχει ιδιωτικό κλειδί. Σαν θυρίδα σε τράπεζα με αριθμό «συνάντηση 7 + Μαρία»: όποιος ξέρει τα στοιχεία βρίσκει τη θυρίδα, αλλά μόνο η τράπεζα, δηλαδή το program, την ανοίγει. |
| **Seeds** | Τα υλικά της διεύθυνσης ενός PDA, π.χ. `["review", session, author]`. Αφού η διεύθυνση είναι μοναδική για κάθε συνδυασμό, το «μία κριτική ανά (session, author)» βγαίνει από μόνο του. |
| **Bump** | Ένας αριθμός (0–255) που το program βρίσκει ώστε η διεύθυνση του PDA να μην έχει ιδιωτικό κλειδί. Τον αποθηκεύουμε στο account, ώστε να μην τον ξαναψάχνουμε. |
| **`init`** | Το Anchor δημιουργεί το account. Αν υπάρχει ήδη, η συναλλαγή αποτυγχάνει με «already in use» (System Program `Custom(0)`). Αυτό είναι το εμπόδιο για τις διπλές πιστοποιήσεις και τις διπλές κριτικές. |
| **`has_one`** | Constraint του Anchor: ένα πεδίο του account πρέπει να είναι ίσο με ένα άλλο account της εντολής, π.χ. `issuer.authority == authority`. Αν δεν είναι, βγαίνει `ConstraintHasOne`, ή το δικό μας σφάλμα αν το δηλώσουμε με `@`. |
| **Signer** | Account που έχει υπογράψει τη συναλλαγή. Αποδεικνύει ότι «αυτός το ζήτησε». |
| **Authority** | Το κλειδί που διοικεί έναν εκδότη. Φτιάχνει events, sessions και topics, εκδίδει, ανακαλεί και ορίζει claim signer. |
| **Claim signer** | Το κλειδί του server για τα QR claims. Εκδίδει **μόνο** Participation. Το `set_claim_signer(None)` το αφαιρεί αμέσως. |
| **Rent / εγγύηση** | Τα lamports που πρέπει να κρατάει ένα account για να υπάρχει, (bytes + 128) × 5.080 lamports, ξαναμετρημένο στο devnet στις 2/11: το `Issuer` κοστίζει 1.463.040, όπως γράφει το spec. Επιστρέφουν όταν το account κλείνει, π.χ. με το `close_review`. |
| **`InitSpace`** | Το Anchor υπολογίζει μόνο του το μέγεθος του account. Στο αποτέλεσμα προσθέτουμε 8 bytes για τον discriminator. |
| **Discriminator** | Τα πρώτα 8 bytes κάθε account και κάθε instruction. Λένε τι τύπος είναι, ώστε ένα Session να μην περάσει για Review. |
| **memcmp offset** | Η θέση ενός πεδίου μέσα στο account, σε bytes. Με το `getProgramAccounts` + `memcmp` φέρνουμε, π.χ., «όλες τις κριτικές του session X». Γι' αυτό η σειρά των πεδίων είναι κλειδωμένη. |
| **Checked arithmetic** | `checked_add` / `checked_sub`: πρόσθεση και αφαίρεση που επιστρέφουν σφάλμα αντί να «γυρίσουν» σε λάθος αριθμό (overflow). |
| **LiteSVM** | Ελαφρύς προσομοιωτής της Solana μέσα στα Rust tests. Τρέχει το πραγματικό `.so` χωρίς validator και μας αφήνει να «πειράξουμε το ρολόι» για τα tests του παραθύρου. |
| **Upgradeable loader / ProgramData** | Το program ζει σε δύο accounts: το program (36 bytes, η σταθερή διεύθυνση) και το ProgramData (ο κώδικας). Το upgrade authority (το `id.json`) μπορεί να ανεβάσει νέα έκδοση στην ίδια διεύθυνση. |
| **IDL account** | Το Anchor 1.1.2 ανεβάζει αυτόματα το IDL on-chain (account `ARtK…tbg7`), ώστε εργαλεία όπως ο Explorer να διαβάζουν τα accounts μας. |
| **Expertise** | Πιστοποίηση γνώσης σε ένα Topic, με level 1–3. Την εκδίδει μόνο ο authority. Δεν ξεκλειδώνει κριτική, γιατί έχει άλλα seeds. |
| **NFC / NFD** | Δύο τρόποι να γραφτεί το ίδιο γράμμα με τόνο: «ά» ως ένας χαρακτήρας (NFC) ή ως «α» + τόνος (NFD). Πριν το hash γυρνάμε πάντα σε NFC. |

## Τι χτίστηκε

| Κομμάτι | Κατάσταση |
| --- | --- |
| Accounts | `Issuer` 160, `Event` 151, `Session` 197, `Topic` 103, `Credential` 124, `Review` 178 bytes. Ακριβώς όπως στο spec, και το ελέγχει το test `account_sizes_match_spec`. |
| Instructions | `init_issuer`, `set_claim_signer`, `create_event`, `create_session`, `issue_credential`, `write_review`, `close_review` (Must) και `revoke_credential`, `create_topic`, `issue_expertise` (Should). |
| Errors | 13 δικά μας, με κωδικούς 6000–6012. Η σειρά είναι κλειδωμένη και τα νέα μπαίνουν μόνο στο τέλος. |
| Tests | 59 σε Rust + LiteSVM, όλα πράσινα. Ανάμεσά τους τα 19 tests αποτυχίας του spec, συν ελέγχους για μεγέθη, offsets και enum indices. |
| Audit | `program-auditor`: SAFE TO DEPLOY, μόνο σημειώσεις Info. |
| Deploy | Devnet, slot 517932137, `.so` 308.960 bytes. Κόστος 1,588 SOL: 1,5704 το ProgramData, 0,0151 το IDL, και τα fees. |
| Client | Codama → `app/generated/reviews`, με το σωστό program ID. |
| Hash | `app/lib/hash.ts`: `metadataHash` (χωρίς salt) και `reviewHash` (salt 16 bytes), με `crypto.subtle`. Τα 5 tests του (`npm test`) συγκρίνουν τα αποτελέσματα με `sha256sum` και ελέγχουν ότι NFC και NFD δίνουν το ίδιο hash. |
| `scripts/issue.ts` | Ροή Γ: CSV → Participation (`--event --session`) ή Expertise (`--topic --level`, και φτιάχνει το topic με `--topic-name`). Μαζί στέλνει 0,01 SOL σε κάθε νέο κάτοχο και παραλείπει όσους έχουν ήδη πιστοποίηση. |
| `scripts/seed-demo.ts` | Τα κείμενα έρχονται από το `scripts/seed-data.json`. Ξανατρέχει χωρίς διπλά, γιατί παραλείπει ό,τι υπάρχει ήδη. |
| Ασφάλεια των scripts | Μόνο devnet: ελέγχει το hostname του RPC και τυπώνει το URL με κρυμμένο το api-key. Το keypair το παίρνουν από path έξω από το repo. |

### Τι υπάρχει στο devnet (από το `seed-demo.ts`)

| Τι | Διεύθυνση |
| --- | --- |
| Εκδότης «Proofly Demo Issuer» (authority `9Gz4…fdAB`) | `Ao27HWCyG7TC9bCSFTvfeVGQ4xJxdeZUFu9xsgaSXok3` |
| Event 1 «Solana Builders Meetup» (με επανάληψη) | `qKnwu4wxUwHk71g9kDnnokmnun6Rmtuiyqp8Gxd8VUk` |
| Session 1/1 | `BvMMJDkqRvEPGyUP6MT7KnXjAnArYdtzFjXqcyS6m37s` |
| Session 1/2 | `Cg9C5Xv4Ns2eDFuMHKWaKk9Yn2UwkYXE7yAqRosmEM97` |
| Event 2 «Workshop: Verifiable reviews on Solana» (χωρίς επανάληψη) | `2TqkAwc6Drc4Zy7DtxY2qygwe48tvty6ich17XhRhvJb` |
| Session 2/1 | `93WkR5jeHVPRM9gzozvAfMkhyKekr77te74URKWpqCgq` |
| Πιστοποίηση συμμετοχής του test wallet `FzKW…qMiH` στο 1/1 | `5SKHvwTrnb3cqz4LQg5cqFxYznKna2wkh9UpQZs9aAuf` |

Παράθυρα: 2/11 17:45 UTC → **5/11 17:46 UTC (19:46 ώρα Ελλάδας)**.

## Κάθε constraint, σε μία γραμμή

**`init_issuer(name)`**
- Υπογράφει ο creator, και το `Issuer` γίνεται PDA στα seeds `["issuer", creator]`, οπότε κάθε creator έχει έναν μόνο εκδότη (already in use).
- name ≤ 50 bytes, αλλιώς `NameTooLong`.
- Ο creator γίνεται και authority, και ο claim signer ξεκινάει ως `None`.

**`set_claim_signer(Option<Pubkey>)`**
- Μόνο ο authority, μέσω `has_one = authority`, αλλιώς `ConstraintHasOne`.
- Με `None` ο παλιός claim signer χάνει αμέσως το δικαίωμα να εκδίδει (`UnauthorizedIssuer`, test 11).

**`create_event(event_id, kind, name, metadata_hash, recurring)`**
- Μόνο ο authority (`ConstraintHasOne`).
- name ≤ 64 bytes (`NameTooLong`).
- PDA `["event", issuer, event_id]`, οπότε ένα `event_id` δεν ξαναχρησιμοποιείται (already in use).

**`create_session(session_id, starts_at, place, metadata_hash, claim_start, claim_end, max_participants)`**
- Μόνο ο authority (`ConstraintHasOne`).
- Το event πρέπει να ανήκει στον ίδιο εκδότη (`EventIssuerMismatch`).
- Event χωρίς επανάληψη δέχεται μόνο `session_id = 1` (`NotRecurring`).
- claim_start < claim_end ≤ claim_start + 7 ημέρες, με `checked_sub` (`InvalidWindow`).
- 1 ≤ max_participants ≤ 1.000 (`InvalidCap`).
- place ≤ 48 bytes (`NameTooLong`).
- Το `starts_at` δεν ελέγχεται σε σχέση με το παράθυρο. Δεν το ζητάει το spec.

**`issue_credential()`**
- Υπογράφει ο authority ή ο τρέχων claim signer, αλλιώς `UnauthorizedIssuer`.
- Το session πρέπει να ανήκει στον ίδιο εκδότη (`SessionIssuerMismatch`).
- claim_start ≤ τώρα ≤ claim_end, **και για τον authority** (`ClaimWindowClosed`).
- issued_count < max_participants, και μετά +1 με `checked_add` (`SessionFull`).
- Μία πιστοποίηση ανά (session, holder), με PDA `["credential", session, holder, 0]` (already in use).
- Το kind είναι πάντα Participation, γραμμένο σταθερά στα seeds. Ο claim signer δεν μπορεί να εκδώσει τίποτε άλλο.

**`write_review(content_hash, rating)`**
- Το session πρέπει να ανήκει στον ίδιο εκδότη (`SessionIssuerMismatch`).
- Η πιστοποίηση πρέπει να είναι στα seeds `["credential", session, author, 0]`: αν λείπει βγαίνει `AccountNotInitialized`, αν είναι άλλου session ή άλλου ανθρώπου `ConstraintSeeds`.
- Μια πιστοποίηση Expertise δεν περνάει, γιατί είναι σε άλλη θυρίδα (`ConstraintSeeds`, test 4).
- Όχι ανακληθείσα πιστοποίηση (`CredentialRevoked`).
- rating 1–5 (`InvalidRating`).
- Ο author δεν είναι ούτε ο authority ούτε ο τρέχων claim signer (`SelfReview`).
- Μία κριτική ανά (session, author), με PDA `["review", session, author]` (already in use).
- Το `review.event` αντιγράφεται από το `session.event`.

**`close_review()`**
- Μόνο ο author: τα seeds χρησιμοποιούν τον signer, μαζί με `has_one = author` (`ConstraintSeeds`).
- `close = author`: η εγγύηση επιστρέφει στον author, και μετά μπορεί να γράψει νέα κριτική.

**`revoke_credential()`**
- Μόνο ο authority (`ConstraintHasOne`). Ο claim signer απορρίπτεται (test 10b).
- Η πιστοποίηση πρέπει να ανήκει στον ίδιο εκδότη (`has_one = issuer`).
- Δεύτερη ανάκληση απορρίπτεται (`CredentialRevoked`), οπότε το `revoked_at` δεν αλλάζει ποτέ.
- Το `issued_count` δεν μειώνεται.

**`create_topic(topic_id, name)`**
- Μόνο ο authority (`ConstraintHasOne`).
- name ≤ 50 bytes (`NameTooLong`).
- PDA `["topic", issuer, topic_id]` (already in use).

**`issue_expertise(level)`**
- Μόνο ο authority (`ConstraintHasOne`). Ο claim signer απορρίπτεται (test 10a).
- Το topic πρέπει να ανήκει στον ίδιο εκδότη (`has_one = issuer`).
- level 1–3 (`InvalidLevel`).
- Μία ανά (topic, holder), με PDA `["credential", topic, holder, 1]` (already in use).

**Γενικά**
- Κάθε account κρατάει το bump του, και κάθε επόμενη χρήση το διαβάζει από εκεί (`bump = x.bump`).
- Κανένα `unwrap()`, `expect()` ή `panic!`. Όλη η αριθμητική γίνεται με `checked_*`.
- Τα strings μετριούνται σε **bytes** UTF-8, όχι σε χαρακτήρες: ένα ελληνικό γράμμα πιάνει 2 bytes.
- Η σειρά των πεδίων είναι κλειδωμένη, γιατί ορίζει τα memcmp offsets. Το ελέγχουν tests με τα πραγματικά bytes.
- Η σειρά του enum `CredentialKind` είναι κλειδωμένη, γιατί ο αριθμός του μπαίνει στα seeds (test `enum_indices_are_locked`).
- Τα error codes 6000–6012 δεν αλλάζουν σειρά, και τα νέα μπαίνουν στο τέλος.

**Off-chain κανόνες από αυτή τη φάση**
- Hash = SHA-256(salt ‖ SHA-256(NFC κείμενο) ‖ SHA-256(φωτογραφία) …). Για metadata δεν υπάρχει salt, για κριτικές το salt είναι 16 bytes, και το κείμενο δεν περνάει από trim.
- Ό,τι γράφεται on-chain ή φαίνεται στο UI είναι στα αγγλικά. Ο εκδότης του demo λέγεται «Proofly Demo Issuer», γιατί δεν είμαστε η IslandDAO.
- Οι περιγραφές του seed μένουν αυτούσιες στο `scripts/seed-data.json`. Αν αλλάξει έστω ένας χαρακτήρας, δεν ταιριάζουν πια με το `metadata_hash`.
- Τα scripts τρέχουν μόνο σε devnet και παίρνουν το keypair από path έξω από το repo.

## Τι απέκλινε από το σχέδιο

- **Παράθυρα του seed: −1 λεπτό έως +72 ώρες, αντί για «από τώρα έως +24 ώρες»** (phase-1.md, 1δ βήμα 6). Το αποφάσισε ο Pana, ώστε τα demo sessions να δέχονται claims στις δοκιμές των Φάσεων 2 και 3 χωρίς νέο seed. Το −1 λεπτό καλύπτει τη διαφορά ρολογιού με το devnet, και όλο το παράθυρο είναι μέσα στο όριο των 7 ημερών του program.
- **«Νέος κάτοχος» στη ροή Γ σημαίνει νέα πιστοποίηση.** Το `issue.ts` στέλνει 0,01 SOL σε κάθε πιστοποίηση που εκδίδει, ακόμα κι αν το wallet πήρε top-up από άλλο session. Ο κανόνας «μία φορά ανά wallet, και μόνο αν έχει < 0,005 SOL» αφορά τη ροή QR (Β4), που την κάνει ο server στη Φάση 2.
- **`issue.ts` κάνει και Expertise** (`--topic --level --topic-name`), όπως λέει το spec για τη ροή Γ και το F11. Το prompt ανέφερε μόνο το `issue_credential`.
- **Δύο πρόσθετες εξαρτήσεις στο κλείσιμο του 1δ:** το `tsx` ως devDependency (`npm test` και scripts) και το `app/lib/hash.ts`, που θα ερχόταν στη Φάση 2 αλλά χρειάστηκε τώρα για τα `metadata_hash` του seed.
- **Το deploy ανέβασε και το IDL on-chain** (0,0151 SOL), γιατί το Anchor 1.1.2 το κάνει αυτόματα.

## Για τη Φάση 2

- Το test wallet `FzKW…qMiH` μπορεί να γράψει κριτική στο session 1/1 μέχρι να κλείσει το account, γιατί η κριτική δεν έχει παράθυρο. Το παράθυρο ισχύει μόνο για τα claims.
- Τα claims στα demo sessions κλείνουν **Πέμπτη 5/11 στις 19:46 ώρα Ελλάδας**.
- Για το QR χρειάζεται `set_claim_signer` με το κλειδί του server, από τον εκδότη `9Gz4…fdAB`.
- Για Helius στα scripts: `RPC_URL=… npx tsx …`, γιατί τα scripts δεν φορτώνουν το `.env.local`.
- Υπόλοιπα στο devnet: `id.json` 7,41 SOL, εκδότης 0,48 SOL.
