# Proofly MVP: Απαιτήσεις, αρχιτεκτονική και roadmap

> Πηγή αλήθειας για το build. v3, 30/10/2026. Από τις 5/11 η **μόνη** πηγή αλήθειας είναι αυτό το αρχείο του repo. Το παλιό Claude Doc δεν ενημερώνεται πια. Κάθε αλλαγή γράφεται εδώ.

Oct 30, 2026 · @Pana · Βήμα 1 από 4 (σχέδιο → τρόπος χτισίματος → setup → build) · v3

## Περίληψη

**Το project σε μία παράγραφο.** Το Proofly είναι ένα reputation layer για πραγματικές εμπειρίες, που ξεκινάει από events: workshops, talks, meetups, συνέδρια. Ένας εκδότης φτιάχνει ένα event με περιγραφή και φωτογραφίες. Αν το event επαναλαμβάνεται, κάθε φορά είναι ένα ξεχωριστό session με δική του περιγραφή, κριτικές και στατιστικά, και το event δείχνει τα συνολικά. Στο τέλος κάθε session ο εκδότης δείχνει ένα QR που αλλάζει κάθε 30 δευτερόλεπτα. Όσοι είναι στην αίθουσα το σκανάρουν και παίρνουν στο Solana wallet τους μια πιστοποίηση συμμετοχής, μόνο μέσα στο χρονικό παράθυρο και μέχρι τον αριθμό ατόμων που όρισε ο εκδότης. Η πιστοποίηση ξεκλειδώνει μία κριτική ανά session, με βαθμό, κείμενο και φωτογραφίες. Το περιεχόμενο μένει σε server, ώστε να μπορεί να αφαιρεθεί, ενώ στο Solana γράφεται το αποτύπωμά του, δεμένο με τον συγγραφέα, την πιστοποίηση και τον εκδότη. Ο καθένας επαληθεύει μόνος του ότι ο συγγραφέας ήταν εκεί και ότι το κείμενο δεν άλλαξε. Ο εκδότης δεν μπορεί να κρίνει τα δικά του, και το δημόσιο ιστορικό του δείχνει πόσο αξιόπιστος είναι. Οι πιστοποιήσεις συμμετοχής και γνώσης μένουν στο wallet του χρήστη ως φορητή φήμη: *verified provenance, not verified truth*, και η φήμη ανήκει στον χρήστη, όχι στην πλατφόρμα.

**Τι άλλαξε στη v3 (30/10, βράδυ):**

- **Όνομα: Proofly** (Α8).
- **Event με ή χωρίς επανάληψη (Β1).** Ένα συνέδριο ή ένα μεμονωμένο workshop έχει ένα session, που δημιουργείται μαζί με το event και δεν φαίνεται ως ξεχωριστό επίπεδο. Ένα επαναλαμβανόμενο workshop έχει πολλά sessions, το καθένα με δική του περιγραφή, φωτογραφίες, κριτικές και στατιστικά.
- **Φωτογραφίες από εκδότη και συμμετέχοντες (Β2):** έως 3 ανά event, session ή κριτική (Should).
- **QR με claim signer, με όρια on-chain (Β3).** Η εξήγηση είναι στην ενότητα «Αποφάσεις».
- **Κατά των bots (Β4):** κάθε session έχει on-chain χρονικό παράθυρο πιστοποίησης και μέγιστο αριθμό συμμετεχόντων. Το QR αλλάζει κάθε 30 δευτερόλεπτα.
- **Νέες ενότητες:** «Tech stack» και «Building roadmap».

**Ευθέως, για τον χρόνο:** μένουν 4 μέρες build (31/10–3/11) και τα Must είναι πλέον 20. Χωράνε μόνο επειδή τον κώδικα τον γράφει το AI, και επειδή τα Should κόβονται χωρίς συζήτηση αν μια μέρα γλιστρήσει.

Ο ρόλος σου στο build: product owner, ελεγκτής κάθε constraint, operator του demo, και moderator.

## Στόχος του demo και σενάριο

Το demo πετυχαίνει αν **πριν τις 5/11** πραγματικοί συμμετέχοντες του IslandDAO έχουν γράψει επαληθευμένες κριτικές για πραγματικά sessions, και στη σκηνή το κοινό κάνει το ίδιο ζωντανά.

1. **Εκδότες:** 2–3 οικοδεσπότες workshops ή talks του retreat, με δικό τους wallet. Στήνουν μόνοι τους event και session από το dashboard. Εσύ είσαι εκδότης για ό,τι οργανώνεις.
2. **Δύο είδη event:** ένα επαναλαμβανόμενο με δύο sessions και ένα χωρίς επανάληψη. Η σελίδα του πρώτου δείχνει μέσο όρο ανά session και συνολικά. Αν κανένα event του retreat δεν επαναλαμβάνεται, το δεύτερο session είναι ένα δικό σου mini-workshop.
3. **QR στην αίθουσα:** στο τέλος κάθε session ο εκδότης ανοίγει το QR σε πλήρη οθόνη. Αλλάζει κάθε 30 δευτερόλεπτα, και οι συμμετέχοντες παίρνουν πιστοποίηση σε δευτερόλεπτα.
4. **Expertise:** ένας εκδότης δίνει «Solana development, επίπεδο 1–3» με το script. Φαίνεται δίπλα στις κριτικές (Α4).
5. **Ζωντανή στιγμή:** QR στη σκηνή του Demo Day → το κοινό παίρνει πιστοποίηση → γράφει κριτική → εμφανίζεται με ✓.
6. **Στιγμή αφαίρεσης:** ως moderator σβήνεις ένα κείμενο. Η σελίδα δείχνει ότι συγγραφέας, πιστοποίηση, βαθμός και αποτύπωμα μένουν on-chain.

Η φράση του pitch: *verified provenance, not verified truth.*

## Ρόλοι

Πέντε ρόλοι. Ο ίδιος άνθρωπος μπορεί να έχει πολλούς, αλλά ένας εκδότης δεν γράφει κριτική για δικό του session.

| Ρόλος | Ποιος στο demo | Τι κάνει | Τι χρειάζεται |
| --- | --- | --- | --- |
| **Issuer** (εκδότης) | Οικοδεσπότες workshops και talks, εσύ | Φτιάχνει events και sessions, ανοίγει QR, εκδίδει από λίστα, ανακαλεί | Wallet σε devnet και λίγο devnet SOL |
| **Claim signer** | Ένα κλειδί που κρατάει ο server | Εκδίδει μόνο πιστοποιήσεις συμμετοχής, μόνο για εκδότες που το εξουσιοδότησαν, μέσα στο παράθυρο και μέχρι το όριο κάθε session | Devnet SOL για εγγυήσεις και top-ups. Το χρηματοδοτείς εσύ |
| **Participant** (συμμετέχων) | Συμμετέχοντες, κοινό του demo | Παίρνει πιστοποιήσεις, γράφει και αποσύρει κριτικές | Wallet σε devnet. Το top-up του claim καλύπτει τα έξοδα |
| **Reader** (αναγνώστης) | Οποιοσδήποτε, οι κριτές | Διαβάζει και επαληθεύει | Τίποτα, ούτε wallet |
| **Moderator** | Εσύ | Αφαιρεί κείμενα, περιγραφές και φωτογραφίες. Δεν αγγίζει τίποτα on-chain | Admin token |

**Ο claim signer με αναλογία:** ο εκδότης είναι ο ιδιοκτήτης ενός χώρου εκδηλώσεων. Δεν δίνει τα κλειδιά του στη ρεσεψιόν. Εξουσιοδοτεί τη ρεσεψιονίστ να σφραγίζει κάρτες συμμετοχής στην πόρτα, και τίποτα άλλο: δεν φτιάχνει events, δεν ανακαλεί, δεν δίνει expertise. Ο ιδιοκτήτης της αφαιρεί την εξουσιοδότηση με μία συναλλαγή.

On-chain αυτό είναι ένα πεδίο `claim_signer` στο `Issuer`. Το `issue_credential` δέχεται υπογραφή είτε από τον authority είτε από αυτό το κλειδί.

## Χάρτης features

31 features, **20 Must**. Νέα στη v3: επαναλαμβανόμενα events, παράθυρο και όριο ανά session, QR που αλλάζει (Must) και φωτογραφίες συμμετεχόντων (Should). Αν μείνουμε πίσω, κόβουμε από κάτω προς τα πάνω: πρώτα τα Could, μετά τα Should.

| ID | Feature | Κομμάτι | Προτεραιότητα | Σημείωση |
| --- | --- | --- | --- | --- |
| F01 | Δημιουργία εκδότη (`init_issuer`) | Program | Must |  |
| F02 | Event: όνομα, είδος, επαναλαμβανόμενο ή όχι, αποτύπωμα περιγραφής (`create_event`) | Program | Must | Χωρίς επανάληψη: το session 1 φτιάχνεται στην ίδια συναλλαγή (Β1) |
| F03 | Session: ημερομηνία, τόπος, δική του περιγραφή, παράθυρο πιστοποίησης, όριο ατόμων (`create_session`) | Program | Must | Β1, Β4 |
| F04 | Εξουσιοδότηση κλειδιού για το QR (`set_claim_signer`) | Program | Must | Β3 |
| F05 | Πιστοποίηση συμμετοχής μέσα στο παράθυρο και κάτω από το όριο (`issue_credential`) | Program | Must | Από authority ή claim signer (Β4) |
| F06 | Κριτική μόνο με πιστοποίηση, μία ανά session (`write_review`) | Program | Must | Ο εκδότης δεν κρίνει τα δικά του (Β4, Β5) |
| F07 | Απόσυρση κριτικής (`close_review`) | Program | Must | Α5 |
| F08 | Topic και expertise 1–3 (`create_topic`, `issue_expertise`) | Program | Should | Α4, μόνο από το script |
| F09 | Ανάκληση πιστοποίησης (`revoke_credential`) | Program | Should | Μένει ορατή, με ώρα ανάκλησης |
| F10 | Αλλαγή περιγραφής event ή session (`update_metadata`) | Program | Could | Απόφαση του Pana (5/11): δεν υλοποιείται, το program δεν αλλάζει. Τα πραγματικά events φτιάχνονται μετά τις φωτογραφίες (F13) |
| F11 | Script έκδοσης από CSV (Comma-Separated Values) + 0,01 devnet SOL | Script | Must | Και expertise, και δεδομένα του demo |
| F12 | Περιγραφές event και session, μόνο αν ταιριάζουν με το αποτύπωμα | Server | Must |  |
| F13 | Φωτογραφίες εκδότη: έως 3 ανά event ή session | Server | Should | Β2 |
| F14 | Κείμενο κριτικής, μόνο αν ταιριάζει με το αποτύπωμα | Server | Must |  |
| F15 | QR claim: κωδικός που αλλάζει, rate limit, top-up μία φορά ανά wallet | Server | Must | Α3, Β3, Β4 |
| F16 | Αφαίρεση περιεχομένου από τον moderator | Server | Should | Κείμενα, περιγραφές, φωτογραφίες |
| F17 | Φωτογραφίες συμμετεχόντων: έως 3 ανά κριτική | Server | Should | Β2 |
| F18 | Σύνδεση wallet σε devnet | Frontend | Must |  |
| F19 | Explore: events με μέσο όρο και πλήθος sessions | Frontend | Must |  |
| F20 | Σελίδα event: συνολικά στατιστικά, sessions, όλες οι κριτικές | Frontend | Must |  |
| F21 | Σελίδα session και φόρμα κριτικής | Frontend | Must | Δική της περιγραφή, φωτογραφίες, κριτικές |
| F22 | Επαλήθευση στον browser | Frontend | Must | «Μη μας εμπιστεύεσαι, έλεγξέ το» |
| F23 | Προφίλ wallet: πιστοποιήσεις και κριτικές | Frontend | Must | Η φορητή φήμη |
| F24 | Σελίδα claim, με «Open in Phantom» για κινητά | Frontend | Must |  |
| F25 | Issuer dashboard: event, session με παράθυρο και όριο, λίστα συμμετεχόντων | Frontend | Must |  |
| F26 | Σελίδα εκδότη: συνολικός μέσος όρος, events, δημόσιο ιστορικό | Frontend | Should | Μαζί οι ανακλήσεις μετά από κριτική |
| F27 | Expertise badges στις κριτικές | Frontend | Should | Μαζί με το F08 |
| F28 | Σελίδα moderation | Frontend | Should |  |
| F29 | Οθόνη QR πλήρους οθόνης, με κωδικό που αλλάζει κάθε 30 δευτερόλεπτα | Frontend | Must | Β4: μια φωτογραφία του QR λήγει σε 1 λεπτό |
| F31 | Διακόπτης «Simulate a server that changed one letter» στο πάνελ επαλήθευσης, για το demo | Frontend | Could | Αλλάζει ένα γράμμα μόνο στο αντίγραφο του browser πριν το hash. Δείχνει ✗, δεν αγγίζει server ή chain |
| F30 | Καταστήματα και προϊόντα, αγορές on-chain, SAS, mainnet, proof of personhood | Όλα | Won't | Α1, Α2 |

## Ροές χρήστη

Επτά ροές. Οι Α, Β, Δ και Ε είναι ο κύκλος του demo.

### Α. Ο εκδότης στήνει event και session (dashboard)

1. Σύνδεση με μία υπογραφή μηνύματος (Sign In With Solana). Την πρώτη φορά: «Become an issuer» → `init_issuer(name)`.
2. «New event»: όνομα, είδος, περιγραφή, έως 3 φωτογραφίες, και διακόπτης «Recurring».
3. **Χωρίς επανάληψη** (συνέδριο, μεμονωμένο workshop): η ίδια φόρμα ρωτάει ημερομηνία, τόπο, παράθυρο πιστοποίησης και όριο ατόμων. Μία συναλλαγή με `create_event` και `create_session`, μία έγκριση στο wallet.
4. **Με επανάληψη:** «Add session» κάθε φορά, με δική του περιγραφή, φωτογραφίες, παράθυρο και όριο.
5. Μετά την επιβεβαίωση, ο browser ανεβάζει περιγραφές και φωτογραφίες. Ο server τις κρατάει μόνο αν ταιριάζουν με τα αποτυπώματα.

### Β. Ο εκδότης δείχνει QR στο session

1. Πρώτη φορά: «Turn on QR claims» → `set_claim_signer(κλειδί του server)`. Μία συναλλαγή.
2. «Show QR» σε ένα session → οθόνη πλήρους οθόνης. Το QR αλλάζει κάθε 30 δευτερόλεπτα, και κάθε κωδικός ισχύει 60 δευτερόλεπτα. Δίπλα φαίνεται ο μετρητής, π.χ. 23/40.
3. Ο συμμετέχων σκανάρει με την κάμερα του κινητού. Αν η σελίδα δεν είναι μέσα σε wallet, δείχνει «Open in Phantom», ένα link που ανοίγει την ίδια σελίδα στον browser του Phantom.
4. «Claim» → ο server ελέγχει ότι ο κωδικός είναι φρέσκος και το rate limit. Ο claim signer στέλνει `issue_credential`, μαζί με top-up 0,01 devnet SOL αν το wallet έχει λιγότερο από 0,005 SOL και δεν έχει ξαναπάρει top-up.
5. Το program ελέγχει παράθυρο και όριο. Η λίστα συμμετεχόντων στο dashboard γεμίζει.

### Γ. Έκδοση από λίστα (script)

1. Για όσους έχασαν το QR, και για expertise: CSV με διευθύνσεις → `npx tsx scripts/issue.ts`.
2. Υπογράφει ο authority του εκδότη, με το κλειδί του από αρχείο. Κάθε νέος κάτοχος παίρνει και 0,01 devnet SOL.

### Δ. Γράψιμο κριτικής

1. Ο συμμετέχων ανοίγει το event. Το frontend βρίσκει σε ποια sessions έχει πιστοποίηση και δείχνει «Write a review» γι' αυτά.
2. Βαθμός, κείμενο και έως 3 φωτογραφίες. Ο browser φτιάχνει salt και αποτύπωμα (ενότητα «Αποτυπώματα και επαλήθευση»).
3. Το wallet υπογράφει `write_review(content_hash, rating)`.
4. Ο browser στέλνει κείμενο και salt στον server, που τα ελέγχει με το account. Αν αυτό αποτύχει, το κείμενο μένει στον browser και ξαναστέλνεται.

### Ε. Επαλήθευση από αναγνώστη

1. «Verify» σε μια κριτική → ο browser διαβάζει τα `Review`, `Credential`, `Session`, `Event` και `Issuer`.
2. Ξαναυπολογίζει το αποτύπωμα από κείμενο και salt. Ελέγχει ότι η πιστοποίηση ανήκει στον συγγραφέα και στο ίδιο session.
3. ✓ ή ✗ για κάθε έλεγχο, με links στον Explorer.

### ΣΤ. Αφαίρεση περιεχομένου (moderator)

1. Ο moderator αφαιρεί κείμενο κριτικής, περιγραφή ή φωτογραφία, με λόγο.
2. Ο server σβήνει το περιεχόμενο και το salt. Η σελίδα γράφει «Removed by moderator» και τον λόγο.
   - Η αφαίρεση του κειμένου μιας κριτικής αφαιρεί μαζί και τις φωτογραφίες της (σβήνονται και τα αρχεία από το Storage), γιατί μια αφαιρεμένη κριτική δεν δείχνει φωτογραφίες.
   - Η αφαίρεση μιας περιγραφής αφήνει τις φωτογραφίες της. Αφαιρούνται μία μία.
3. On-chain δεν αλλάζει τίποτα. Ο βαθμός συνεχίζει να μετράει (Α7).

### Ζ. Απόσυρση και νέα κριτική (συγγραφέας)

1. «Withdraw» → `close_review`, η εγγύηση επιστρέφει.
2. Μπορεί να γράψει νέα κριτική για το ίδιο session (Α5). Και οι δύο συναλλαγές μένουν στο ιστορικό.

## Αρχιτεκτονική

Τρία κομμάτια: **το program on-chain επιβάλλει όλους τους κανόνες, ο server φυλάει περιεχόμενο και κάνει τα QR claims, το frontend δείχνει και επαληθεύει.** Αν ένας κανόνας ζούσε στον server, θα τον παράκαμπτε όποιος στέλνει τη συναλλαγή κατευθείαν στο RPC (Μάθημα 8, ερώτηση 1.2).

Η αλυσίδα: ο Issuer φτιάχνει Events, κάθε Event έχει Sessions, για κάθε Session εκδίδονται Credentials, και κάθε Credential συμμετοχής ξεκλειδώνει μία Review. Το Topic είναι η πηγή του expertise. Ο claim signer είναι το μόνο κλειδί στον server, και μπορεί μόνο να εκδίδει συμμετοχές.

| Κομμάτι | Τι είναι | Τι εμπιστεύεται να κάνει |
| --- | --- | --- |
| Program | Rust/Anchor στο devnet | Όλους τους κανόνες: ποιος εκδίδει, ποιος γράφει, πόσες φορές |
| Server | API, βάση δεδομένων, αποθήκη φωτογραφιών, claim signer | Να φυλάει περιεχόμενο και να εκδίδει συμμετοχές από QR, μόνο για εκδότες που το εξουσιοδότησαν |
| Frontend | Σελίδες στον browser | Τίποτα: κάθε έλεγχο τον ξανακάνει διαβάζοντας το blockchain |

## On-chain program

Ένα Anchor program, `reviews`, με **έξι είδη accounts και έντεκα instructions, από τα οποία τα 7 είναι Must**. Ξεκινάει από τον κώδικα του Μαθήματος 8. Οι κανόνες του Β3 και του Β4 (παράθυρο, όριο, όχι ο εκδότης) ζουν εδώ, ώστε να μην τους παρακάμπτει ούτε ένας χακαρισμένος server.

### Accounts

| Account | Seeds | Πεδία | Bytes · εγγύηση στο devnet (lamports) | Πληρώνει |
| --- | --- | --- | --- | --- |
| `Issuer` | `["issuer", creator]` | creator, authority, claim\_signer (`Option<Pubkey>`), name (≤ 50 bytes), bump | 160 · 1.463.040 | ο creator |
| `Event` | `["event", issuer, event_id]` | issuer, event\_id (u64), kind (Workshop, Talk, Meetup, Course, Conference), recurring (bool), name (≤ 64 bytes), metadata\_hash `[u8; 32]`, bump | 151 · 1.417.320 | ο authority |
| `Session` | `["session", event, session_id]` | event, issuer, session\_id (u64), starts\_at, place (≤ 48 bytes), metadata\_hash, claim\_start, claim\_end (i64), max\_participants, issued\_count (u32), bump | 197 · 1.651.000 | ο authority |
| `Topic` | `["topic", issuer, topic_id]` | issuer, topic\_id (u64), name (≤ 50 bytes), bump | 103 · 1.173.480 | ο authority |
| `Credential` | `["credential", scope, holder, kind]` | issuer, scope (session ή topic), holder, kind (Participation, Expertise), level, issued\_at, revoked, revoked\_at, bump | 124 · 1.280.160 | όποιος υπογράφει |
| `Review` | `["review", session, author]` | author, session, event, credential, content\_hash `[u8; 32]`, rating, created\_at, bump | 178 · 1.554.480 | ο author |

- **Εγγύηση** = (bytes + 128) × 5.080 lamports, με την τιμή του devnet της 9/10. Ξαναμετριέται πριν το deploy.
- **Event χωρίς επανάληψη:** το dashboard στέλνει `create_event` και `create_session` στην ίδια συναλλαγή. Όταν `recurring = false`, το program επιτρέπει μόνο το session 1. Έτσι η πιστοποίηση και η κριτική δένονται πάντα με ένα session, χωρίς δεύτερο τρόπο λειτουργίας.
- **Γιατί μετρητής στο `Session`:** το `issued_count` επιβάλλει το όριο on-chain. Βάζει τις εκδόσεις ενός session σε σειρά (write lock), αλλά για 50–200 άτομα αυτό κοστίζει λίγα δευτερόλεπτα. Στις κριτικές δεν βάζουμε μετρητή, ώστε να γράφονται παράλληλα.
- **Γιατί το `Review` κρατάει και το event:** για να βγαίνουν οι κριτικές ενός event με ένα ερώτημα. Το program ελέγχει ότι `review.event == session.event`.
- **Μέσοι όροι** ανά session, event και εκδότη υπολογίζονται από τα `Review`. Κανένας μετρητής on-chain γι' αυτούς.
- **Λίστες** με `getProgramAccounts` + `memcmp`: `Event` issuer @8 · `Session` event @8, issuer @40 · `Credential` issuer @8, scope @40, holder @72 · `Review` author @8, session @40, event @72, credential @104.

### Instructions

| Instruction | Υπογράφει | Έλεγχοι | Σφάλμα όταν αποτυγχάνει | MoSCoW |
| --- | --- | --- | --- | --- |
| `init_issuer(name)` | creator | name ≤ 50 bytes · ένας εκδότης ανά creator | `NameTooLong` · already in use | Must |
| `set_claim_signer(Option<Pubkey>)` | authority | `has_one = authority` | `ConstraintHasOne` | Must |
| `create_event(event_id, kind, name, metadata_hash, recurring)` | authority | `has_one = authority` · name ≤ 64 bytes | `ConstraintHasOne` · `NameTooLong` | Must |
| `create_session(session_id, starts_at, place, metadata_hash, claim_start, claim_end, max_participants)` | authority | `has_one = authority` · `event.issuer == issuer` · recurring ή session\_id = 1 · claim\_start < claim\_end ≤ claim\_start + 7 ημέρες · 1 ≤ max\_participants ≤ 1.000 · place ≤ 48 bytes | `ConstraintHasOne` · `EventIssuerMismatch` · `NotRecurring` · `InvalidWindow` · `InvalidCap` · `NameTooLong` | Must |
| `issue_credential()` | authority **ή** claim signer | ο υπογράφων είναι ο authority ή ο claim signer · `session.issuer == issuer` · claim\_start ≤ τώρα ≤ claim\_end · issued\_count < max\_participants, μετά +1 · μία ανά (session, holder) | `UnauthorizedIssuer` · `SessionIssuerMismatch` · `ClaimWindowClosed` · `SessionFull` · already in use | Must |
| `write_review(content_hash, rating)` | author | `session.issuer == issuer` · credential στα seeds `["credential", session, author, Participation]` · όχι revoked · rating 1–5 · author ≠ authority και ≠ claim signer · review `init` | `SessionIssuerMismatch` · `AccountNotInitialized` · `ConstraintSeeds` · `CredentialRevoked` · `InvalidRating` · `SelfReview` · already in use | Must |
| `close_review()` | author | seeds + `bump = review.bump` · `has_one = author` · `close = author` | `ConstraintSeeds` | Must |
| `revoke_credential()` | authority | `has_one = authority` · `credential.issuer == issuer` · όχι ήδη revoked, ώστε το `revoked_at` να μην αλλάζει ποτέ μετά την πρώτη ανάκληση · `revoked = true`, `revoked_at = τώρα`. Το `issued_count` δεν μειώνεται | `ConstraintHasOne` · `CredentialRevoked` | Should |
| `create_topic(topic_id, name)` | authority | όπως το `create_event` | `ConstraintHasOne` · `NameTooLong` · already in use | Should |
| `issue_expertise(level)` | μόνο authority | level 1–3 · `topic.issuer == issuer` · μία ανά (topic, holder) | `ConstraintHasOne` · `InvalidLevel` · already in use | Should |
| `update_metadata(metadata_hash)` | authority | event ή session του εκδότη | `ConstraintHasOne` | Could |

**Το παράθυρο ισχύει για όλους, και για τον authority.** Για όσους έχασαν το QR, το script τρέχει μέσα στο παράθυρο. Προεπιλογή στο dashboard: από 1 ώρα πριν μέχρι 24 ώρες μετά την έναρξη του session.

**Το `SelfReview` σταματάει το προφανές, όχι το έξυπνο.** Ένας εκδότης με δεύτερο wallet μπορεί να δώσει πιστοποίηση στον εαυτό του. Αυτό το δείχνει μόνο το δημόσιο ιστορικό του εκδότη (ενότητα «Ρίσκα»). Ο έλεγχος αφορά τον τρέχοντα claim signer, οπότε ένας claim signer που αφαιρέθηκε μπορεί να γράψει κριτική αν έχει πιστοποίηση.

### Tests που πρέπει να αποτυγχάνουν

Κάθε γραμμή είναι ένα test. Αν κάποιο **περάσει**, λείπει έλεγχος.

1. Κριτική χωρίς πιστοποίηση → `AccountNotInitialized`
2. Κριτική με πιστοποίηση άλλου session του ίδιου event → `ConstraintSeeds`
3. Κριτική με την πιστοποίηση άλλου ανθρώπου → `ConstraintSeeds`
4. Κριτική με expertise αντί για συμμετοχή → αποτυγχάνει (άλλη θυρίδα)
5. Κριτική με ανακληθείσα πιστοποίηση → `CredentialRevoked`
6. Ο εκδότης γράφει κριτική για δικό του session → `SelfReview`
7. Δεύτερη κριτική στο ίδιο session → already in use
8. Βαθμός 0 ή 6 → `InvalidRating`
9. Έκδοση από κλειδί που δεν είναι ούτε authority ούτε claim signer → `UnauthorizedIssuer`
10. Ο claim signer δοκιμάζει expertise ή ανάκληση → `ConstraintHasOne`
11. Μετά το `set_claim_signer(None)`, ο παλιός claim signer δεν εκδίδει → `UnauthorizedIssuer`
12. Έκδοση για session άλλου εκδότη → `SessionIssuerMismatch`
13. Session σε event άλλου εκδότη → `EventIssuerMismatch`
14. Κλείσιμο κριτικής άλλου → `ConstraintSeeds`
15. Έκδοση πριν ανοίξει το παράθυρο → `ClaimWindowClosed`
16. Έκδοση αφού κλείσει το παράθυρο, και από τον authority → `ClaimWindowClosed`
17. Έκδοση πάνω από το όριο ατόμων → `SessionFull`
18. Δεύτερο session σε event χωρίς επανάληψη → `NotRecurring`
19. Παράθυρο με claim\_end ≤ claim\_start ή μεγαλύτερο από 7 ημέρες → `InvalidWindow`

## Αποτυπώματα και επαλήθευση

Ένας τύπος για κάθε περιεχόμενο που ζει στον server: **`SHA-256(salt ‖ SHA-256(κείμενο) ‖ SHA-256(φωτογραφία₁) ‖ …)`**. Το account on-chain κρατάει μόνο αυτά τα 32 bytes. SHA-256 = Secure Hash Algorithm 256-bit. Το ‖ σημαίνει «κόλλημα με αυτή τη σειρά».

| Περιεχόμενο | Πεδίο on-chain | Salt | Φωτογραφίες |
| --- | --- | --- | --- |
| Κριτική | `Review.content_hash` | 16 τυχαία bytes, σβήνεται μαζί με το κείμενο | Έως 3 (F17, Should) |
| Περιγραφή event | `Event.metadata_hash` | Κανένα: είναι δημόσια πληροφορία του εκδότη | Έως 3 (F13, Should) |
| Περιγραφή session | `Session.metadata_hash` | Κανένα | Έως 3 (F13, Should). Αν είναι κενή, η σελίδα δείχνει την περιγραφή του event |

**Γιατί το κείμενο περνάει πρώτα από δικό του hash.** Κάθε κομμάτι γίνεται ένα σταθερό αποτύπωμα 32 bytes πριν κολλήσει με τα άλλα. Έτσι δεν υπάρχει αμφισημία για το πού τελειώνει το κείμενο και πού αρχίζει η φωτογραφία (το «ab» + «c» = «a» + «bc» του Μαθήματος 8). Και οι φωτογραφίες στις κριτικές μπαίνουν αργότερα χωρίς αλλαγή στο program.

**Γιατί salt στις κριτικές.** Ένα σύντομο κείμενο, όπως «Τέλειο!», μαντεύεται: δοκιμάζεις χιλιάδες φράσεις μέχρι κάποια να δώσει το ίδιο hash, όπως ανοίγεις με υπομονή ένα λουκέτο τριών ψηφίων. Το salt προσθέτει 128 τυχαία bits, οπότε μετά την αφαίρεση το hash δεν προδίδει τίποτα.

1. **Κείμενο:** Unicode NFC, μετά UTF-8, χωρίς trim. Κριτική έως 1.000 χαρακτήρες, περιγραφή έως 2.000. Το NFC χρειάζεται για τα ελληνικά: το «ά» γράφεται είτε ως ένας χαρακτήρας είτε ως «α» + τόνος.
2. **Φωτογραφία:** ο browser τη μικραίνει (π.χ. 1.600 px, JPEG) και παίρνει το hash των bytes που θα ανέβουν. Έτσι browser και server κρατούν τα ίδια bytes.
3. **Salt:** 16 bytes από `crypto.getRandomValues` στον browser του συγγραφέα.
4. **Ο server** κρατάει περιεχόμενο μόνο αν ο ίδιος υπολογισμός δίνει το hash του account.
5. **Αφαίρεση:** σβήνονται περιεχόμενο και salt μαζί.
6. **Μία συνάρτηση hash**, σε ένα κοινό αρχείο για frontend, server και tests, ώστε να μην αποκλίνουν ποτέ.

**Τι αποδεικνύει:** ποιο wallet υπέγραψε, με ποια πιστοποίηση, για ποιο session, ποιου εκδότη, πότε, και ότι το περιεχόμενο δεν άλλαξε από τότε. **Τι δεν αποδεικνύει:** ότι λέει την αλήθεια.

## Off-chain server

Ο server **φυλάει περιεχόμενο, κάνει τα QR claims και κρατάει cache των λιστών. Δεν επιβάλλει κανέναν κανόνα:** αν πέσει, ό,τι είναι on-chain μένει και επαληθεύεται. Χάνονται μόνο κείμενα και φωτογραφίες. Τρέχει μέσα στην ίδια εφαρμογή Next.js, ως route handlers.

### API (Application Programming Interface)

| Μέθοδος | Διαδρομή | Τι κάνει | Έλεγχοι | MoSCoW |
| --- | --- | --- | --- | --- |
| GET | `/api/auth` | Νέο nonce για το μήνυμα του SIWS, μόνο στο κλικ «Sign in» και στα scripts, και το wallet του τρέχοντος cookie αν υπάρχει. Σβήνει τα ληγμένα nonces | Έως 20 ενεργά nonces ανά IP (5 λεπτά), αλλιώς 429 | Must |
| GET | `/api/auth/me` | Ποιος είναι συνδεδεμένος, μόνο από το cookie: `{wallet, expiresAt}` αν το `proofly_auth` είναι έγκυρο, αλλιώς `{wallet: null}`, πάντα 200. Το καλούν οι σελίδες του εκδότη σε κάθε φόρτωση | Χωρίς βάση, nonce ή RPC· `Cache-Control: no-store` | Must |
| POST | `/api/auth` | Σύνδεση με υπογραφή μηνύματος (Sign In With Solana), cookie 8 ωρών | Υπογραφή, nonce μίας χρήσης, λήξη 5 λεπτών | Must |
| DELETE | `/api/auth` | Αποσύνδεση: σβήνει το cookie | — | Must |
| GET | `/api/index` | Εκδότες, events, sessions, κριτικές, topics και πιστοποιήσεις expertise από το blockchain, αποκωδικοποιημένα, με cache 10 δευτερολέπτων, και `covers` (η φωτογραφία 1 κάθε event). Έως 5 `getProgramAccounts` ανά ανανέωση, ποτέ πάνω από 4 μαζί (τα expertise με discriminator @0 + `kind` @104), και ένα `getMultipleAccounts` για τα topics. Δεν έχει πιστοποιήσεις συμμετοχής, και η επαλήθευση δεν το χρησιμοποιεί | — | Must |
| POST | `/api/meta/:account` | Περιγραφή και λίστα `photos` με τα sha256 των φωτογραφιών (έως 3) event ή session. Γράφει μία κράτηση `pending` ανά φωτογραφία | Ο authority συνδεδεμένος · το `metadata_hash` ταιριάζει με περιγραφή + λίστα | Must (φωτογραφίες: Should) |
| GET | `/api/meta/:account` | Περιγραφή, URLs φωτογραφιών, κατάσταση | — | Must |
| POST | `/api/reviews` | Αποθηκεύει `{review, text, salt, photos}`, όπου `photos` τα sha256 των φωτογραφιών (έως 3). Γράφει μία κράτηση `pending` ανά φωτογραφία | Το `Review` υπάρχει, owner το program, το hash ταιριάζει. Αν σταλεί δύο φορές, το αποτέλεσμα είναι ίδιο (idempotent) | Must |
| PUT | `/api/photos/:owner/:position` | Τα bytes μίας φωτογραφίας (JPEG ή WebP). Μία ανά request, γιατί μια Vercel Function δέχεται έως 4,5 MB | Με αυτή τη σειρά: ≤ 2 MB και όσο διαβάζεται το body (413) · τύπος από τα magic bytes, χωρίς EXIF ή XMP (400) · sha256 ίσο με κράτηση της θέσης στη βάση (422) · μόνο τότε μία ανάγνωση RPC: η κράτηση ανήκει στο τρέχον on-chain hash του owner (409). Χωρίς σύνδεση: η κράτηση δεσμεύει τα bytes. Idempotent | Should |
| GET | `/api/reviews?event=…` ή `?session=…` | Κείμενα, salts, φωτογραφίες και κατάσταση | — | Must |
| GET | `/api/claim-signer` | `{address, low}`: το public key του claim signer του server, για το «Turn on QR claims», και αν το υπόλοιπό του είναι κάτω από 0,5 SOL. Το secret key δεν φεύγει ποτέ από τον server | — | Must |
| GET | `/api/sessions/:session/qr` | Ο τρέχων κωδικός του QR | Ο authority του session συνδεδεμένος · claim signer ενεργός | Must |
| POST | `/api/claim` | `{token, wallet}` → `issue_credential` και top-up, επιστρέφει το signature | Κωδικός ≤ 60 δευτερόλεπτα · rate limit ανά IP και wallet · προέλεγχος παραθύρου και ορίου | Must |
| GET | `/api/admin/session` | Αν ο moderator είναι συνδεδεμένος: `{signedIn, expiresAt}`, από το cookie `proofly_admin` | `Cache-Control: no-store` · 503 χωρίς `ADMIN_TOKEN` ή με token κάτω από 32 χαρακτήρες | Should |
| POST | `/api/admin/session` | `{token}` → cookie `proofly_admin` = `<λήξη>.<base64url(HMAC-SHA256(ADMIN_TOKEN, "admin.<λήξη>"))>`, 1 ώρα, `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/admin`. Το token μόνο στο body, ποτέ σε URL ή log | `timingSafeEqual(SHA-256(token), SHA-256(ADMIN_TOKEN))` · `Origin` ίσο με το host (403) · λάθος token 401 | Should |
| DELETE | `/api/admin/session` | Αποσύνδεση: σβήνει το cookie | — | Should |
| DELETE | `/api/admin/content/:id` | Αφαίρεση κειμένου, περιγραφής ή φωτογραφίας, με λόγο. `:id` = η διεύθυνση της κριτικής, του event ή του session. Body `{what, sha256?, reason}`: `what` = `review` (κείμενο και salt, μαζί και οι φωτογραφίες της κριτικής), `description` ή `photo` (με `sha256` τα bytes της φωτογραφίας). Πρώτα η βάση, μετά το Storage, με key που ξαναϋπολογίζεται από `owner/content_hash/position`. Idempotent: κρατάει τον πρώτο λόγο | Cookie `proofly_admin` (401) · `Origin` ίσο με το host (403) · λόγος 3–200 χαρακτήρες μετά το trim (400) · 404 αν δεν υπάρχει περιεχόμενο | Should |

**Κενή περιγραφή.** Αν δεν υπάρχει γραμμή στο `meta` και το on-chain `metadata_hash` είναι ίσο με `metadataHash("")`, το `GET /api/meta/:account` επιστρέφει `description: ""` και `status: active`, χωρίς γραμμή στη βάση. Χωρίς γραμμή και με άλλο hash, η κατάσταση είναι `missing` (η περιγραφή δεν ανέβηκε ποτέ).

**Ο κωδικός του QR.** Είναι `HMAC(μυστικό, session ‖ αριθμός διαστήματος 30 δευτερολέπτων)`, κομμένος σε 12 χαρακτήρες. HMAC = Hash-based Message Authentication Code. Αναλογία: μια σφραγίδα με ημερομηνία, που μόνο ο server ξέρει να φτιάξει και που λήγει σε ένα λεπτό. Δεν χρειάζεται βάση: ο server ξαναυπολογίζει τον κωδικό και συγκρίνει. Ακριβώς: `base64url(HMAC-SHA256(QR_SECRET, session ‖ u64 LE του αριθμού διαστήματος))`, οι πρώτοι 12 χαρακτήρες. Ο server δέχεται το τρέχον και το προηγούμενο διάστημα (άρα ισχύει 30–60 δευτερόλεπτα) και συγκρίνει με `timingSafeEqual`. Το QR δείχνει το URL `/c/<session>.<κωδικός>`, ώστε η σελίδα να ξέρει ποιο session αφορά.

**Η σύνδεση του εκδότη.** Μία υπογραφή μηνύματος (`signMessage`) στην αρχή, δωρεάν και χωρίς συναλλαγή. Ο server επαληθεύει την υπογραφή με το public key και δίνει cookie 8 ωρών. Αναλογία: υπογράφεις ένα σημείωμα, δεν κάνεις κίνηση στην τράπεζα. Ροή: `GET /api/auth` δίνει nonce → το wallet υπογράφει το μήνυμα, που περιέχει domain, διεύθυνση, nonce και ώρες → `POST /api/auth` ελέγχει ότι το domain είναι το host του request, την υπογραφή και το nonce. **Το cookie** λέγεται `proofly_auth` και είναι `<wallet>.<λήξη σε unix δευτερόλεπτα>.<base64url(HMAC-SHA256(AUTH_SECRET, "<wallet>.<λήξη>"))>`, με `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/` και διάρκεια 8 ωρών. Δεν χρειάζεται πίνακας: ο server ξαναυπολογίζει το HMAC, όπως στον κωδικό του QR.

### Δεδομένα (Supabase)

- `meta`: account (PK, primary key: το μοναδικό κλειδί της γραμμής), kind (event, session), description (null μετά από αφαίρεση, migration 0004), status, removed\_reason
- `photos`: id, owner (event, session ή review), **content\_hash**, storage\_key, sha256, position, status (**pending**, active, removed), **removed\_reason**. **Μοναδικό: (owner, content\_hash, position).**
- `reviews`: review (PK), session, event, author, **content\_hash**, text, salt, status, removed\_reason, created\_at
- `claims`: **id (PK)**, session, wallet, ip, tx\_signature, topped\_up, created\_at. Από εδώ βγαίνουν και τα rate limits.
- **`auth_nonces`**: nonce (PK), expires\_at, used\_at, **ip**. Τα nonces του `/api/auth` ζουν στη βάση, γιατί στο Vercel κάθε instance έχει δική του μνήμη.
- Οι φωτογραφίες ζουν στο Supabase Storage (bucket `photos`, δημόσιο για ανάγνωση, ≤ 2 MB, JPEG ή WebP), όχι μέσα στη βάση. Key `<owner>/<content_hash>/<position>.jpg`, χωρίς αντικατάσταση, με `cache-control: max-age=300`: ένα CDN ή ένας browser μπορεί να κρατάει αντίγραφο μέχρι να λήξει, άρα μια αφαίρεση φτάνει παντού μέσα σε 5 λεπτά.

Προσθήκες σε σχέση με την αρχική λίστα (σε έντονα), και γιατί:

- **`reviews.content_hash`:** το PDA `["review", session, author]` μένει ίδιο μετά από `close_review` και νέα κριτική (Α5), άρα το `review` δεν είναι μοναδικό στον χρόνο. Το `POST /api/reviews` γράφει ή αντικαθιστά τη γραμμή μόνο αν κείμενο + salt (+ φωτογραφίες) δίνουν το **τρέχον** on-chain `content_hash`. Αν η γραμμή έχει ήδη αυτό το hash, δεν αλλάζει τίποτα (idempotent). Το κείμενο εμφανίζεται μόνο όταν το `content_hash` της γραμμής είναι ίσο με το on-chain. Μια αντικατάσταση ξεκινάει με `status` active, γιατί είναι νέο περιεχόμενο.
- **`photos.content_hash`:** το hash on-chain στο οποίο ανήκει η φωτογραφία: `metadata_hash` για event και session, `content_hash` για κριτική. Μια φωτογραφία εμφανίζεται μόνο όταν αυτό είναι ίσο με το τρέχον on-chain hash του owner. Έτσι οι φωτογραφίες μιας νέας κριτικής μπαίνουν δίπλα στις παλιές χωρίς σύγκρουση στο μοναδικό κλειδί, και οι παλιές απλώς παύουν να εμφανίζονται, χωρίς transaction ανάμεσα σε πολλές κλήσεις.
- **`photos.removed_reason`:** η αφαίρεση φωτογραφίας από moderator γίνεται «με λόγο» (ροή ΣΤ), όπως στα κείμενα.
- **`photos.status = pending`** (migration 0003, Φάση 3β): κράτηση χωρίς αρχείο, με `storage_key` κενό. Τη γράφει το POST αφού ελέγξει όλο το hash με τη λίστα των sha256. Το `PUT /api/photos` τη γεμίζει και τη γυρίζει σε `active`. Μια φωτογραφία που δεν ανέβηκε ποτέ φαίνεται ως «Photo not uploaded»: στην επαλήθευση, το δηλωμένο sha256 μπαίνει στη θέση της, οπότε το κείμενο επαληθεύεται και μόνο εκείνη η φωτογραφία παίρνει ⚠.
- **`claims.id`:** η αρχική λίστα δεν είχε κλειδί. Μία γραμμή ανά προσπάθεια claim, οπότε το `tx_signature` μπορεί να είναι κενό.
- **`auth_nonces`:** «μίας χρήσης, λήξη 5 λεπτών» σε όλα τα instances. Η κατανάλωση είναι ένα `UPDATE … SET used_at = now() WHERE nonce = … AND used_at IS NULL AND expires_at > now()`: αν δεν επιστρέψει γραμμή, το nonce απορρίπτεται.
- **`auth_nonces.ip`** (migration 0002): για το όριο του `GET /api/auth` ανά IP. Το ίδιο request σβήνει πρώτα τα ληγμένα nonces, οπότε ο πίνακας δεν μεγαλώνει.
- Όλοι οι πίνακες έχουν RLS (Row Level Security) χωρίς policies: μόνο ο server, με το secret key, διαβάζει και γράφει.

### Κανόνες

- **Secrets, ποτέ στο git:** `RPC_URL`, `ADMIN_TOKEN`, `CLAIM_SIGNER_KEYPAIR`, `QR_SECRET`, `AUTH_SECRET`, τα κλειδιά του Supabase.
- **Claims σε ουρά:** `issue_credential` και top-up στην ίδια συναλλαγή, μία συναλλαγή τη φορά, λόγω του ορίου του RPC.
- **Top-up** μόνο αν το wallet έχει λιγότερο από 0,005 SOL, και μία φορά ανά wallet.
- **Όριο για τον claim signer:** κάτω από 0,5 devnet SOL, τα claims σταματάνε και ο server σε ειδοποιεί.
- **Ορφανό περιεχόμενο**, χωρίς account on-chain, δεν εμφανίζεται.

## Frontend

Δεκατέσσερις οθόνες, έντεκα Must. Το UI (User Interface) είναι **στα αγγλικά** και **σχεδιασμένο πρώτα για κινητό**. Το prototype v3 είναι το οπτικό spec. Όπου διαφέρει από αυτό το έγγραφο, ισχύει το έγγραφο.

| Διαδρομή | Οθόνη | Τι δείχνει | MoSCoW |
| --- | --- | --- | --- |
| `/` | Explore | Events: εξώφυλλο, όνομα, εκδότης, μέσος όρος, πλήθος sessions και κριτικών. Τα events των εκδοτών El Pana (`5YqtZWSFnUbq67V9RUGfz7dVuJG88311MM6DyKmzrSzV`) και Tester (`HJEPpGk7BfMpMKhi4BE7CzjDqG8dogKxxoiRHZ5zCdpf`), με έλεγχο στη διεύθυνση, που το όνομά τους αρχίζει με «Test» δεν εμφανίζονται εδώ. Μένουν προσβάσιμα με το link τους, και η σελίδα του εκδότη τα μετράει κανονικά. Με το ίδιο φίλτρο, η κάρτα ελέγχου του Explore παραλείπει τις κριτικές τους. Καμία κριτική δεν παραλείπεται επειδή αποτυγχάνει σε έλεγχο: αν αποτύχει η νεότερη πραγματική κριτική, η κάρτα γράφει «Not checked». Οι αριθμοί «Live on devnet» μετράνε όλα τα accounts, και τα κρυμμένα | Must |
| `/e/[event]` | Event | Συνολικά στατιστικά, λίστα sessions με μέσο όρο το καθένα, όλες οι κριτικές με φίλτρο. Σε event χωρίς επανάληψη, δείχνει κατευθείαν το μοναδικό session | Must |
| `/e/[event]/s/[session]` | Session | Δική του περιγραφή και φωτογραφίες, μέσος όρος, κριτικές με ✓ participant και ✓ hash, «Write a review» | Must |
| `/e/[event]/s/[session]/write` | Φόρμα κριτικής | Αστέρια, κείμενο έως 1.000 χαρακτήρες, έως 3 φωτογραφίες (Should), υπογραφή, link συναλλαγής | Must |
| Πάνελ σε κάθε κριτική | Επαλήθευση | Βήμα βήμα: κριτική, αποτύπωμα, πιστοποίηση στο ίδιο session, όχι ο εκδότης, εκδότης. ✓ ή ✗ στο καθένα. Διακόπτης παραποίησης (F31): Could | Must |
| `/u/[wallet]` | Προφίλ | Πιστοποιήσεις ανά εκδότη (οι ανακληθείσες σημειωμένες) και κριτικές | Must |
| `/c/[token]` | Claim | Σύνδεση wallet. Αν η σελίδα δεν είναι μέσα σε wallet, «Open in Phantom». Μετά «Claim» και «Write review». Αν ο κωδικός έχει λήξει (απάντηση του server, ή η σελίδα είναι ανοιχτή πάνω από 60 δευτερόλεπτα), «Scan the current QR» προς το `/claim` | Must |
| `/claim` | Claim μέσα από το app | Για όποιον είναι ήδη στον browser του Phantom. «Scan QR» με κάμερα (`getUserMedia` + `BarcodeDetector` του browser), μόνο αν ο browser έχει και τα δύο. Πεδίο «Paste a claim link»: δέχεται το `<session>.<κωδικός>` ή ολόκληρο URL του δικού μας host με διαδρομή ακριβώς `/c/<session>.<κωδικός>`. Οτιδήποτε άλλο απορρίπτεται με μήνυμα, ποτέ redirect σε ξένο site. Link «Claim» στο header | Should |
| `/issue` | Issuer dashboard | Σύνδεση με υπογραφή, νέο event (με ή χωρίς επανάληψη), session με παράθυρο και όριο, QR claims, λίστα συμμετεχόντων. Ανάκληση: Should | Must |
| `/issue/s/[session]/qr` | Οθόνη QR | Πλήρης οθόνη, κωδικός που αλλάζει κάθε 30 δευτερόλεπτα, μετρητής claims και ορίου | Must |
| `/i/[issuer]` | Εκδότης | Συνολικός μέσος όρος, events, sessions, εκδόσεις, ανακλήσεις, ανακλήσεις **μετά από κριτική** | Should |
| `/admin` | Moderation | Αφαίρεση κειμένων, περιγραφών και φωτογραφιών, με λόγο | Should |
| `/terms` | Όροι χρήσης | Δημόσια, στα αγγλικά. Οι κανόνες περιεχομένου του publisher policy, αναφορές, moderation. Link στο footer κάθε σελίδας | Must |
| `/privacy` | Πολιτική απορρήτου | Δημόσια, στα αγγλικά. Τι κρατάμε και πώς αφαιρείται. Link στο footer κάθε σελίδας | Must |

## Μη λειτουργικές απαιτήσεις

Πώς πρέπει να δουλεύει, πέρα από το τι κάνει. Οι πιο κρίσιμες για το demo είναι το κινητό, τα bots και το RPC.

- **Δίκτυο:** devnet. Το program είναι upgradeable, με upgrade authority το CLI (Command Line Interface) keypair σου.
- **RPC (Remote Procedure Call):** δωρεάν devnet endpoint της Helius: 10 αιτήματα το δευτερόλεπτο, 5 `getProgramAccounts` και 1 `sendTransaction` το δευτερόλεπτο ([τιμές](https://www.helius.dev/pricing)). Γι' αυτό οι λίστες περνάνε από το cache του `/api/index` και τα claims μπαίνουν σε ουρά. Η επαλήθευση μιας κριτικής διαβάζει κατευθείαν από το RPC, ώστε να μην εμπιστεύεται το cache.
- **Κατά των bots, σε στρώσεις (Β4).** On-chain: παράθυρο, όριο ατόμων, μία πιστοποίηση ανά wallet και session. Off-chain: QR που αλλάζει κάθε 30 δευτερόλεπτα, rate limit, top-up μία φορά ανά wallet, όριο υπολοίπου. **Αυτό που δεν λύνεται:** ένας άνθρωπος μέσα στην αίθουσα με πολλά wallets. Το περιορίζει το όριο ατόμων, και ο εκδότης βλέπει τον μετρητή.
- **Κόστος ανά συμμετέχοντα:** μία κριτική ≈ 0,00155 SOL εγγύηση + 0,000005 fee. Το top-up των 0,01 devnet SOL φτάνει για 6 κριτικές.
- **Budget σε devnet SOL:** deploy περίπου 3 · claim signer για 100 claims × (0,0013 πιστοποίηση + 0,01 top-up) ≈ 1,2 · 0,1 σε κάθε εκδότη ≈ 0,3. **Σύνολο περίπου 5–6 SOL**, που μαζεύεις από σήμερα.
- **Ασφάλεια:** κάθε instruction έχει test επιτυχίας και test αποτυχίας. Κανένα keypair στο git. Τα κλειδιά του server ζουν στα secrets του Vercel.
- **Ιδιωτικότητα:** on-chain μόνο διευθύνσεις, αποτυπώματα, βαθμοί, ώρες, ονόματα events και τόποι. Κείμενα και φωτογραφίες off-chain, που αφαιρούνται μέσα σε λίγα λεπτά.
- **Φωτογραφίες:** έως 3 ανά event, session ή κριτική. Ο browser τις μικραίνει στα 1.600 px, έως 2 MB, σε JPEG ή WebP.
- **Ταχύτητα:** η σελίδα ενός event φορτώνει σε λιγότερο από 3 δευτερόλεπτα με έως 100 κριτικές.
- **Κινητό:** όλες οι οθόνες λειτουργούν σε πλάτος τηλεφώνου. Η ροή QR δοκιμάζεται μέσα στον browser του Phantom, σε 2 κινητά.
- **Demo χωρίς ρίσκο:** πραγματικά δεδομένα on-chain από τις 3/11 και βίντεο εφεδρείας 2 λεπτών.
- **Για τις ερωτήσεις των κριτών:** κάθε constraint εξηγείται σε μία γραμμή, από σένα.

## Κριτήρια αποδοχής του demo

Το MVP είναι έτοιμο όταν τσεκαριστούν όλα τα παρακάτω, ως τις 4/11 το βράδυ.

- [ ] Program στο devnet, με program ID και IDL στο README.
- [ ] Όλα τα tests περνάνε, μαζί με τα 19 tests αποτυχίας.
- [ ] Τουλάχιστον 2 εκδότες έστησαν μόνοι τους event από το dashboard.
- [ ] Ένα επαναλαμβανόμενο event με 2 sessions και ένα event χωρίς επανάληψη. Η σελίδα του πρώτου δείχνει μέσο όρο ανά session και συνολικά.
- [ ] Τουλάχιστον 15 πιστοποιήσεις με QR, σε πραγματικά κινητά, από τουλάχιστον 2 διαφορετικά τηλέφωνα.
- [ ] Ένας κωδικός QR παλιότερος από 60 δευτερόλεπτα απορρίπτεται, και ένα claim εκτός παραθύρου αποτυγχάνει on-chain.
- [ ] Τουλάχιστον 10 κριτικές από ανθρώπους εκτός από σένα.
- [ ] Κάποιος τρίτος επαληθεύει μια κριτική χωρίς τη βοήθειά σου.
- [ ] Ένα wallet χωρίς πιστοποίηση δεν μπορεί να γράψει, και το UI εξηγεί γιατί.
- [ ] Ο εκδότης δεν μπορεί να γράψει κριτική για δικό του session.
- [ ] Ένα κείμενο αφαιρέθηκε, και η σελίδα δείχνει ότι η εγγραφή on-chain μένει.
- [ ] Βίντεο εφεδρείας 2 λεπτών.

## Ρίσκα

Τα δύο μεγαλύτερα ρίσκα δεν είναι τεχνικά: ο χρόνος, και το αν θα βρεις εκδότες με sessions στις 2–3/11.

| Ρίσκο | Πιθανότητα | Αντίμετρο |
| --- | --- | --- |
| Ο χρόνος: 4 μέρες build για 20 Must | Υψηλή | Η σειρά του roadmap, freeze στις 4/11, τα Should κόβονται χωρίς συζήτηση |
| Δεν βρίσκεις εκδότες με sessions στις 2–3/11 | Μέση | Μίλα σε 2–3 οικοδεσπότες αύριο. Εφεδρεία: εσύ εκδότης για δικά σου sessions |
| Κανένα event δεν επαναλαμβάνεται στο retreat | Υψηλή | Το δεύτερο session είναι δικό σου mini-workshop |
| Σύγκρουση συμφέροντος: ο εκδότης κρίνεται και αποφασίζει ποιος θα τον κρίνει | Βέβαιη, δομική | `SelfReview` on-chain · QR που δεν διαλέγει ονόματα · δημόσιο ιστορικό με τις ανακλήσεις μετά από κριτική. Το λες ανοιχτά στο pitch |
| Διαρροή του QR ή bots | Μέση | QR που αλλάζει κάθε 30 δευτερόλεπτα, παράθυρο και όριο on-chain, rate limit, top-up μία φορά ανά wallet |
| Ένας άνθρωπος με πολλά wallets μέσα στην αίθουσα | Μέση | Το όριο ατόμων και ο μετρητής στην οθόνη του εκδότη. Το proof of personhood είναι εκτός MVP |
| Phantom σε κινητό: testnet mode και άνοιγμα στον browser του wallet | Υψηλή | «Open in Phantom» με το browse link ([docs](https://docs.phantom.com/phantom-deeplinks/other-methods/browse)) στο domain `phantom.com` (όχι `phantom.app`: αυτό λένε τα τρέχοντα docs και το παράδειγμα του Phantom Connect SDK). Στο Android `intent://` link με `package=app.phantom`, ώστε το Chrome να το δίνει κατευθείαν στο app. Οδηγίες 3 βημάτων, δοκιμή σε 2 κινητά ως 2/11 |
| Όρια του δωρεάν RPC, π.χ. 1 συναλλαγή το δευτερόλεπτο | Μέση | Cache λιστών, ουρά claims, δημόσιο devnet endpoint ως εφεδρεία |
| Κλοπή του κλειδιού του claim signer | Χαμηλή | Μόνο συμμετοχές, μέσα σε παράθυρο και όριο. Κάθε εκδότης τον αφαιρεί με `set_claim_signer(None)`. Όριο υπολοίπου |
| Ακατάλληλες φωτογραφίες από συμμετέχοντες | Μέση | Moderation, έως 3 ανά κριτική |
| Λίγο devnet SOL, όρια στο faucet | Μέση | Μάζεψε 5–6 SOL σταδιακά, από σήμερα |
| Κενό ασφαλείας σε κώδικα γραμμένο από AI | Μέση | Τα 19 tests αποτυχίας, δεύτερος agent που κάνει μόνο έλεγχο ασφαλείας, και εξηγείς εσύ κάθε constraint πριν το deploy |
| Ασυμβατότητα εκδόσεων εργαλείων | Μέση | Ξεκίνημα από το επίσημο template και κλείδωμα εκδόσεων στο setup |

## Αποφάσεις

Όλες οι αποφάσεις έκλεισαν στις 30/10. Κάθε αλλαγή από εδώ και πέρα αλλάζει το build, οπότε γράφεται πρώτα εδώ.

| # | Απόφαση | Επιλογή |
| --- | --- | --- |
| Α1 | Σενάριο demo | Μόνο events: workshops, talks, meetups, συνέδρια |
| Α2 | Πού ζουν οι πιστοποιήσεις | Δικό μας program. Το SAS (Solana Attestation Service) ίσως στην v2 |
| Α3 | Τρόπος έκδοσης | Script και QR, και τα δύο Must |
| Α4 | Expertise | Ναι, μόνο εμφάνιση (Should) |
| Α5 | Επεξεργασία κριτικής | Απόσυρση και νέα κριτική |
| Α6 | Ποιος πληρώνει την εγγύηση της κριτικής | Ο χρήστης, με top-up στο claim |
| Α7 | Ο βαθμός μετά την αφαίρεση κειμένου | Μετράει, με σήμανση |
| Α8 | Όνομα | **Proofly** |
| Β1 | Δομή του event | Με ή χωρίς επανάληψη. Κάθε session κρίνεται χωριστά, με δική του περιγραφή. Το event δείχνει τα συνολικά |
| Β2 | Φωτογραφίες | Από εκδότη και συμμετέχοντες, έως 3 ανά event, session ή κριτική (Should) |
| Β3 | Ποιος υπογράφει το QR | Claim signer με όρια on-chain. Δες την εξήγηση από κάτω |
| Β4 | Κατά της κατάχρησης | Απαγορεύεται το self-review. Παράθυρο και όριο ατόμων on-chain, QR που αλλάζει, rate limit |
| Β5 | Μία κριτική ανά | Session |

**Β3: γιατί claim signer.** Συνέκρινα τρεις τρόπους:

| Τρόπος | Στην αίθουσα | Ασφάλεια | Δουλειά ως τις 5/11 |
| --- | --- | --- | --- |
| **Claim signer με όρια on-chain** (επιλογή) | Σκανάρεις και έχεις πιστοποίηση σε 2–3 δευτερόλεπτα. Ο εκδότης δεν κάνει τίποτα | Το κλειδί του server εκδίδει μόνο συμμετοχές, μόνο μέσα στο παράθυρο και μέχρι το όριο. Το κύριο κλειδί του εκδότη μένει στο wallet του | Μικρή: ένα πεδίο και ένας έλεγχος |
| Ο εκδότης εγκρίνει κάθε αίτημα από το wallet του | Αργή: ο εκδότης πρέπει να είναι στο laptop και να εγκρίνει σε ομάδες | Η πιο «καθαρή»: κανένα κλειδί στον server | Μεγάλη: ουρά αιτημάτων και ομαδική υπογραφή |
| Κουπόνι υπογεγραμμένο από τον εκδότη, επαληθευμένο on-chain (Ed25519, Μάθημα 10) | Γρήγορη | Καλή, αλλά η συσκευή του εκδότη πρέπει να υπογράφει νέο κουπόνι κάθε 30 δευτερόλεπτα | Μεγάλη, και καινούργια ύλη |

Ο claim signer είναι ο πιο γρήγορος στην αίθουσα και ο φθηνότερος σε κώδικα. Το ρίσκο του, ένα κλειδί στον server, το περιορίζουν οι κανόνες on-chain: ακόμα κι αν κλαπεί, εκδίδει μόνο συμμετοχές σε ανοιχτά sessions και μέχρι το όριό τους. Κάθε εκδότης τον απενεργοποιεί με μία συναλλαγή. Το κουπόνι Ed25519 είναι η αναβάθμιση για μετά το retreat.

## Tech stack

Ένα repository, δύο εργαλειοθήκες: **Rust/Anchor για το program, TypeScript/Next.js για όλα τα υπόλοιπα.** Ξεκινάμε από το επίσημο template `kit/nextjs-anchor` του create-solana-dapp, που έχει ήδη συνδεδεμένα Next.js, wallet, Anchor και Codama ([template](https://solana.com/developers/templates/nextjs-anchor)).

| Κομμάτι | Επιλογή | Γιατί |
| --- | --- | --- |
| Program | Rust + Anchor 1.1.2 (ίδια έκδοση με το template και το CLI σου), Solana CLI 3.1.10 (Agave) | Είναι ήδη στο WSL σου από το Μάθημα 7 |
| Tests του program | LiteSVM σε Rust (`npm run anchor-test`), Surfpool για τοπικό δίκτυο | Έτσι έρχεται το template. Γρήγορα, χωρίς validator |
| Δίκτυο | Devnet, upgradeable program |  |
| Client του program | Codama: από το IDL βγάζει type-safe client για `@solana/kit` ([docs](https://solana.com/docs/programs/codama/clients)) | Κανένα χειροποίητο serialization. Δεν χρειαζόμαστε το TypeScript πακέτο του Anchor |
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS v4 | Αυτά δίνει το επίσημο template |
| Wallet | Το Wallet Standard layer που έχει ήδη το template (`app/lib/wallet`), με `@solana/kit` 6. Δεν το αλλάζουμε | Βρίσκει μόνο του Phantom, Solflare και Backpack |
| Κινητό | Browse deeplink του Phantom για το «Open in Phantom» ([docs](https://docs.phantom.com/phantom-deeplinks/other-methods/browse)): `https://phantom.com/ul/browse/<url>?ref=<ref>`, στο Android `intent://phantom.com/ul/browse/…#Intent;scheme=https;package=app.phantom;end` (domain `phantom.com` και όχι `phantom.app`, όπως στα τρέχοντα docs του Phantom) | Ανοίγει τη σελίδα του claim μέσα στον browser του wallet |
| Server | Route handlers του ίδιου Next.js | Μία εφαρμογή, ένα deploy |
| Βάση και φωτογραφίες | Supabase: Postgres και Storage | Μία υπηρεσία για τα δύο, με δωρεάν πακέτο |
| Hosting | Vercel, deploy σε κάθε push στο GitHub | Φτιαγμένο για Next.js |
| RPC | Helius, δωρεάν devnet endpoint | Δικό μας endpoint με γνωστά όρια |
| Hash | Web Crypto (`crypto.subtle`), ένα κοινό αρχείο για browser, server και script | Ίδιος κώδικας παντού |
| QR | Βιβλιοθήκη `qrcode`, HMAC από το `crypto` του Node |  |
| Scripts | TypeScript με τον client του Codama και `@solana/kit` | Ο ίδιος client με το frontend |
| Κώδικας | GitHub: `anchor/` (program), `app/` (Next.js), `scripts/`, `docs/` (αυτό το spec) |  |
| Build με AI | Claude Code στο WSL, με το επίσημο skill `solana-dev` του Solana Foundation, CLAUDE.md και subagents | Βήμα 3. Το program χτίζεται και κάνει deploy στον υπολογιστή σου, με το κλειδί σου |

**Τι δεν χρησιμοποιούμε:** το `@solana/web3.js` v1, γιατί είναι η παλιά βιβλιοθήκη, και ξεχωριστό backend. Το Replit, που είχαμε πει στο Μάθημα 7, μένει εφεδρεία: το Vercel με το Supabase κάνουν την ίδια δουλειά με λιγότερα βήματα για Next.js.

## Building roadmap

Πέντε φάσεις, **freeze την Τετάρτη 4/11 και demo την Πέμπτη 5/11**. Κάθε φάση τελειώνει με κάτι που τρέχει στο devnet ή στο Vercel, όχι με «σχεδόν έτοιμο».

| Φάση | Πότε | Τι χτίζεται | Τελειώνει όταν |
| --- | --- | --- | --- |
| 0. Setup | Παρ 30/10 βράδυ – Σάβ 31/10 πρωί | Λογαριασμοί GitHub, Vercel, Supabase, Helius · Βήμα 3: Claude Code στο WSL, CLAUDE.md, skill, subagents · scaffold από το template · devnet SOL | Το template τρέχει τοπικά, το `anchor build` περνάει, υπάρχει ένα πρώτο deploy στο Vercel |
| 1. Program | Σάβ 31/10 – Κυρ 1/11 μεσημέρι | 6 accounts, πρώτα τα 7 Must instructions, 19 tests αποτυχίας · εσύ εξηγείς κάθε constraint · deploy στο devnet · client με Codama · script έκδοσης | Όλα τα tests πράσινα, και το script φτιάχνει εκδότη, event, session και πιστοποίηση στο devnet |
| 2. Server και βασικές οθόνες | Κυρ 1/11 – Δευ 2/11 | Supabase schema, API, claim signer, QR που αλλάζει · Explore, Event, Session, φόρμα, επαλήθευση, προφίλ, claim | Ολόκληρος ο κύκλος από κινητό στο devnet: QR → claim → κριτική → επαλήθευση |
| 3. Dashboard και πραγματικοί χρήστες | Δευ 2/11 βράδυ – Τρ 3/11 | Issuer dashboard και οθόνη QR · μετά τα Should με τη σειρά: φωτογραφίες, moderation, σελίδα εκδότη, expertise, ανάκληση · sessions με 2–3 εκδότες | Τα κριτήρια αποδοχής είναι τσεκαρισμένα |
| 4. Freeze | Τετ 4/11 | Μόνο διορθώσεις · session «Demo Day» με παράθυρο την ώρα του demo · pitch, slides, βίντεο εφεδρείας, πρόβα | Δύο πρόβες χωρίς σφάλμα |

**Αν μια φάση γλιστρήσει, κόβουμε με αυτή τη σειρά:** το Could (διακόπτης παραποίησης, F31· το F10 δεν υλοποιείται), μετά τα Should από το τέλος προς την αρχή: ανάκληση, expertise, σελίδα εκδότη, moderation (γίνεται με το χέρι στη βάση), φωτογραφίες. **Δεν κόβονται ποτέ:** οι κανόνες on-chain (παράθυρο, όριο, μία κριτική ανά session, όχι ο εκδότης), η επαλήθευση και το ζωντανό link στο devnet.

**Παράλληλα, με ανθρώπους:** το Σάββατο μιλάς σε 2–3 οικοδεσπότες και κλείνετε sessions για Δευτέρα–Τρίτη. Την Κυριακή μαζεύεις τα wallets τους, ώστε να είναι έτοιμοι εκδότες.

### Τι γίνεται με το μάθημα

- **Μάθημα 8 (PDAs):** ολοκληρώνεται μέσα στη Φάση 1.
- **Μαθήματα 9 (CPI, Cross-Program Invocation), 10 (Introspection) και 11 (Tokens):** μετά το retreat. Το 10 είναι η βάση για το κουπόνι Ed25519 της v2.
- **Μάθημα 12 (Frontend & wallets):** γίνεται πάνω στον πραγματικό κώδικα, στη Φάση 2. Εκεί μπαίνει και το `signMessage`.
- **Μετά από κάθε φάση:** ένα σύντομο `lesson-XX.md` με ό,τι χτίστηκε και κάθε νέο constraint σε μία γραμμή.

## Δημοσίευση στο Solana dApp Store

- **Package name: `io.github.xpanagiotis.proofly`. Δεν αλλάζει ποτέ.** Το portal το δένει με την εφαρμογή για πάντα.
- APK: WebView shell με το `solana-mobile webshell`, versionName 1.0.0, start URL `https://proofly-chi-two.vercel.app`. Το φτιάχνει ο Pana στο τερματικό 3. Το keystore και οι κωδικοί του μένουν έξω από το repo.
- `/manifest.webmanifest` (`app/manifest.ts`): όνομα, εικονίδια και χρώματα για το CLI.
- Mobile Wallet Adapter για web (`app/lib/mwa-register.ts`): `@solana-mobile/wallet-standard-mobile`, μόνο `solana:devnet`. Εγγράφεται σε Chrome στο Android και στο shell, όχι μέσα στον browser ενός wallet. Στο `/c/[token]`, αν το μόνο wallet είναι το MWA, μένει και το «Open in Phantom», εκτός από το shell.
- Κουμπί «Report» σε κάθε κριτική: mailto προς το email της σταθεράς `SUPPORT_EMAIL` (`app/lib/site.ts`), με τη διεύθυνση της κριτικής. Χωρίς route.
- «Hide this author» σε κάθε κριτική (το block που ζητάει το publisher policy): λίστα στο `localStorage`, μόνο σε αυτή τη συσκευή. Αναιρείται με «Show hidden authors» και μετά «Unhide this author». Δεν αφαιρεί τίποτα για τους άλλους, και ο βαθμός συνεχίζει να μετράει.
- Μέσα στο WebView shell (user agent με `Solana Mobile Web Shell`) δεν υπάρχει file chooser ούτε κάμερα, οπότε δεν εμφανίζονται το «Add photos» και το «Scan QR». Στη θέση τους, η γραμμή «Photos and QR scanning work in your phone's browser». Το «Paste a claim link» μένει.
- Υπεύθυνος επεξεργασίας στο `/privacy`: Xenos Panagiotis, με το email της `SUPPORT_EMAIL`.
- Assets του portal: `docs/store/`.

## Γλωσσάρι

Μόνο οι όροι που εμφανίζονται πρώτη φορά εδώ. Οι υπόλοιποι είναι στα `lesson-XX.md`.

| Όρος | Τι σημαίνει |
| --- | --- |
| MVP | Minimum Viable Product: η μικρότερη εκδοχή που αποδεικνύει την ιδέα |
| MoSCoW | Must, Should, Could, Won't: κατάταξη των features κατά προτεραιότητα |
| Issuer | Ο εκδότης πιστοποιήσεων. Η ταυτότητά του είναι η διεύθυνση του `Issuer` account |
| Event | Αυτό που προσφέρει ο εκδότης: workshop, talk, meetup, συνέδριο |
| Recurring | Επαναλαμβανόμενο event: έχει πολλά sessions. Χωρίς επανάληψη έχει ένα, που δεν φαίνεται ως ξεχωριστό επίπεδο |
| Session | Μία συγκεκριμένη φορά του event, με ημερομηνία, τόπο και δική του περιγραφή. Σε αυτή δίνεται η πιστοποίηση και γράφεται η κριτική |
| Claim window | Το χρονικό παράθυρο ενός session μέσα στο οποίο εκδίδονται πιστοποιήσεις. Το επιβάλλει το program |
| Max participants / issued\_count | Το όριο ατόμων ενός session και ο μετρητής των πιστοποιήσεων που έχουν εκδοθεί, on-chain |
| Topic | Θέμα γνώσης, π.χ. «Solana development», για τις πιστοποιήσεις expertise |
| Credential | Πιστοποίηση: account που λέει «ο εκδότης Χ βεβαιώνει κάτι για το wallet Υ» |
| Participation / Expertise | Συμμετοχή, που ξεκλειδώνει κριτική / γνώση, που δείχνει πόσο ξέρει ο reviewer |
| Revoke | Ανάκληση: η πιστοποίηση μένει ορατή αλλά σημειώνεται άκυρη, με την ώρα της ανάκλησης |
| Claim signer | Κλειδί του server που ο εκδότης εξουσιοδοτεί να εκδίδει μόνο πιστοποιήσεις συμμετοχής. Είναι ένας delegate: εξουσιοδοτημένος υπογράφων με περιορισμένα δικαιώματα |
| Self-review | Κριτική του εκδότη για δικό του session. Απαγορεύεται |
| Content hash / metadata hash | Το αποτύπωμα του περιεχομένου μιας κριτικής / της περιγραφής ενός event ή session |
| SHA-256 | Secure Hash Algorithm 256-bit: η συνάρτηση που βγάζει αποτύπωμα 32 bytes |
| HMAC | Hash-based Message Authentication Code: αποτύπωμα με μυστικό κλειδί. Μόνο όποιος έχει το κλειδί μπορεί να το φτιάξει ή να το ελέγξει |
| Salt | Τυχαία bytes μπροστά από το περιεχόμενο πριν το hash, ώστε το hash να μη μαντεύεται |
| NFC | Normalization Form C: μία, ενιαία γραφή για κάθε χαρακτήρα Unicode |
| UTF-8 | Ο τρόπος που τα γράμματα γίνονται bytes. Κάθε ελληνικό γράμμα πιάνει 2 bytes |
| `signMessage` / Sign In With Solana | Υπογραφή ενός απλού μηνύματος από το wallet. Δωρεάν, δεν πάει στο blockchain. Αποδεικνύει στον server ποιος είσαι |
| QR claim / claim token | Σκανάρεις QR και παίρνεις πιστοποίηση / ο κωδικός μέσα στο QR, που αλλάζει κάθε 30 δευτερόλεπτα |
| Top-up | Μικρή αποστολή devnet SOL, για να πληρώσει ο χρήστης εγγύηση και fee |
| Rate limit | Όριο αιτημάτων ανά δευτερόλεπτο ή ανά λεπτό. Αν το ξεπεράσεις, παίρνεις σφάλμα 429 |
| Proof of personhood | Απόδειξη ότι πίσω από ένα wallet υπάρχει ένας μοναδικός άνθρωπος. Εκτός MVP |
| `@solana/kit` | Η σύγχρονη JavaScript βιβλιοθήκη του Solana, διάδοχος του `@solana/web3.js` |
| Wallet Standard | Το κοινό πρότυπο με το οποίο μια σελίδα βρίσκει τα wallets του browser (Phantom, Solflare, Backpack) και τους ζητάει υπογραφές |
| Codama | Εργαλείο που διαβάζει το IDL και γράφει έτοιμους TypeScript clients για το program |
| Route handler | Ένα αρχείο του Next.js που απαντάει σε ένα URL του API, σαν μικρός server |
| Supabase / Vercel / Helius | Βάση δεδομένων και αποθήκη αρχείων / hosting της εφαρμογής / πάροχος RPC |
| SAS | Solana Attestation Service: δημόσιο program του Solana Foundation για πιστοποιήσεις |
| Idempotent | Αν το στείλεις δύο φορές, το αποτέλεσμα είναι ίδιο με μία |
| Deep link | Link που ανοίγει μια σελίδα μέσα σε συγκεκριμένη εφαρμογή, π.χ. στον browser του Phantom |
| Feature freeze | Από εκεί και πέρα μόνο διορθώσεις, κανένα νέο feature |
