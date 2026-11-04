# Φάση 2: Server και βασικές οθόνες. Τι μάθαμε

## Σύνοψη

Χτίσαμε τον server (route handlers του Next.js), τη βάση στο Supabase και τις οθόνες του app. Ο πλήρης κύκλος δουλεύει από κινητό, μέσα στον browser του Phantom, στο devnet και στο production URL `proofly-chi-two.vercel.app`: σκανάρισμα του QR με την κάμερα → «Open in Phantom» → claim με νέο wallet και top-up → κριτική → Verify 5/5.

Η βασική ιδέα της φάσης: **ο server βοηθάει, δεν αποφασίζει**. Κάθε κανόνας ζει στο program της Φάσης 1. Ο server κάνει μόνο ελέγχους πριν στείλει τη συναλλαγή (prechecks), για να μην πληρώνουμε fees σε συναλλαγές που θα αποτύχουν. Η επαλήθευση γίνεται στον browser του αναγνώστη, με ανάγνωση κατευθείαν από το RPC. Έτσι ούτε ο server ούτε η cache μπορούν να δείξουν ✓ που δεν ισχύει.

Τα tests του `npm test` είναι 60, όλα πράσινα, και τρέχουν χωρίς δίκτυο.

## Γλωσσάρι

| Όρος | Τι σημαίνει |
| --- | --- |
| **Route handler** | Αρχείο `app/api/**/route.ts` του Next.js που απαντάει σε HTTP requests. Αυτός είναι όλος ο server μας: δεν υπάρχει ξεχωριστό backend. |
| **`server-only`** | Πακέτο που κάνει το build να αποτύχει αν ένα αρχείο με secrets φτάσει στον browser. Το βάζουμε μόνο στο `clients.ts` και στα route handlers, γιατί σκάει έξω από το Next (π.χ. στο `npm test`). |
| **Lazy env** | Οι μεταβλητές περιβάλλοντος ελέγχονται όταν ζητηθούν, όχι στο import. Έτσι το `next build` περνάει ακόμα κι αν λείπουν secrets. |
| **RLS** (Row Level Security) | Κανόνες του Postgres για το ποιος βλέπει ποια γραμμή. Το ενεργοποιήσαμε σε όλους τους πίνακες **χωρίς** policies: κανείς δεν διαβάζει με το δημόσιο κλειδί, μόνο ο server με το secret key. Σαν αποθήκη χωρίς πόρτα προς τον δρόμο: μπαίνεις μόνο από το γραφείο. |
| **SIWS** (Sign In With Solana) | Σύνδεση με υπογραφή ενός μηνύματος από το wallet (`signMessage`, δωρεάν, όχι συναλλαγή). Το μήνυμα έχει domain, nonce, ώρα έκδοσης και λήξης. Ο server ελέγχει την υπογραφή και «καίει» το nonce. |
| **Nonce** | Τυχαίος αριθμός μίας χρήσης (πίνακας `auth_nonces`, λήξη 5 λεπτών). Σαν το νούμερο της ουράς στο ταχυδρομείο: δεν το ξαναχρησιμοποιείς. Εμποδίζει να ξαναπαιχτεί μια παλιά υπογραφή (replay). |
| **HMAC** (Hash-based Message Authentication Code) | Hash με μυστικό κλειδί. Μόνο όποιος ξέρει το κλειδί φτιάχνει σωστό HMAC, και όποιος το ξέρει μπορεί να το ελέγξει ξαναϋπολογίζοντάς το. Το χρησιμοποιούμε στον κωδικό του QR (`QR_SECRET`) και στο cookie (`AUTH_SECRET`). |
| **Stateless cookie** | Το `proofly_auth` = `<wallet>.<λήξη>.<HMAC>`. Ο server δεν κρατάει sessions σε βάση: ξαναϋπολογίζει το HMAC σε κάθε request. Ισχύει 8 ώρες. |
| **Rotating QR** | Ο κωδικός του QR αλλάζει κάθε 30 δευτερόλεπτα: `HMAC(QR_SECRET, session ‖ αριθμός διαστήματος)`. Ο server δέχεται το τρέχον και το προηγούμενο διάστημα, άρα ένας κωδικός ισχύει 30–60 δευτερόλεπτα. Μια φωτογραφία του QR που στάλθηκε σε κάποιον εκτός αίθουσας λήγει γρήγορα. |
| **Rate limit** | Όριο στα requests ανά χρονικό παράθυρο. Αυστηρό ανά wallet (5 σε 10 λεπτά), χαλαρό ανά IP (`max_participants` + 20), γιατί όλη η αίθουσα βγαίνει από το ίδιο Wi-Fi με την ίδια δημόσια IP. |
| **Top-up** | Ο server στέλνει 0,01 SOL στο νέο wallet μαζί με την πιστοποίηση, ώστε να έχει fees και rent για να γράψει κριτική. Μόνο αν το υπόλοιπο είναι κάτω από 0,005 SOL και μία φορά ανά wallet. |
| **Queue (ουρά συναλλαγών)** | Μία συναλλαγή τη φορά ανά instance του server, γιατί το δωρεάν πλάνο του Helius δέχεται ένα `sendTransaction` το δευτερόλεπτο. Στο 429 (Too Many Requests) ξαναδοκιμάζει με αναμονή (backoff). |
| **Polling confirmation** | Η επιβεβαίωση της συναλλαγής γίνεται ρωτώντας `getSignatureStatuses` ξανά και ξανά (κάθε 0,8 δευτ., έως 20 δευτ.), όχι με WebSocket, που δεν κρατάει μέσα σε function του Vercel. Αν δεν επιβεβαιωθεί ως τότε, επιστρέφει «pending» και ο browser συνεχίζει να ρωτάει. |
| **Idempotent** | Το ίδιο request δύο φορές έχει το ίδιο αποτέλεσμα με μία. Τα `POST /api/reviews` και `/api/meta` είναι idempotent, ώστε ένα retry μετά από κακό δίκτυο να μη χαλάει τίποτα. |
| **Outbox** | Το κείμενο της κριτικής μένει στο `localStorage` του browser μέχρι ο server να το δεχτεί. Αν πέσει το δίκτυο αφού γράφτηκε το hash on-chain, το κείμενο δεν χάνεται και ξαναστέλνεται. |
| **memcmp** | Φίλτρο του `getProgramAccounts` που συγκρίνει bytes σε συγκεκριμένη θέση. Το προφίλ φέρνει όλες τις πιστοποιήσεις ενός wallet με `memcmp` στο `holder`, offset 72. |
| **Deeplink / universal link** | Link που ανοίγει μια εφαρμογή αντί για σελίδα. Το `https://phantom.com/ul/browse/<url>?ref=<ref>` ανοίγει τη σελίδα μας μέσα στον browser του Phantom. |
| **Android intent link** | `intent://…#Intent;scheme=https;package=app.phantom;end`: λέει στο Chrome του Android «δώσ' το κατευθείαν στο app με αυτό το package». Χωρίς αυτό, το Chrome άνοιγε το universal link σαν απλή σελίδα. |
| **Deployment Protection** | Τα preview URLs του Vercel ζητάνε login. Το Phantom δεν τα ανοίγει, γι' αυτό δοκιμάζουμε μόνο στο production URL. |

## Τι χτίστηκε

### Βάση (2α)

| Κομμάτι | Κατάσταση |
| --- | --- |
| `supabase/migrations/0001_init.sql` | Πίνακες `meta`, `photos`, `reviews`, `claims`, `auth_nonces`, με RLS χωρίς policies. Bucket `photos`: δημόσιο για ανάγνωση, ≤ 2 MB, JPEG ή WebP. |
| `scripts/check-db.ts` | Ελέγχει στήλες, γράφει και σβήνει γραμμή, ανεβάζει και σβήνει αρχείο. Το τρέχει ο Pana με `--env-file`. |
| Server modules | `env.ts` (lazy), `supabase.ts`, `rpc.ts`, `clients.ts` (`server-only`, lazy singletons). |
| Μόνο devnet | Ένα κοινό module (`app/lib/devnet.ts`) για browser, server και scripts: το hostname του RPC πρέπει να περιέχει `devnet`, και το URL τυπώνεται με κρυμμένο api-key. Το `ClusterSelect` του template έφυγε. |
| Test του seed | Οι περιγραφές του `seed-data.json` δίνουν ακριβώς τα `metadata_hash` που είναι στο devnet. |

### API (2β)

| Route | Τι κάνει |
| --- | --- |
| `/api/auth` | `GET` nonce, `POST` σύνδεση με SIWS (θέτει το cookie `proofly_auth`), `DELETE` αποσύνδεση. |
| `/api/index` | Όλα τα accounts του program, αποκωδικοποιημένα, με cache 10 δευτερολέπτων. |
| `/api/meta/:account` | Περιγραφές events και sessions. Γράφει μόνο ο authority, και μόνο αν το κείμενο ταιριάζει με το on-chain `metadata_hash`. |
| `/api/reviews` | `POST`: κρατάει κείμενο + salt μόνο αν ταιριάζουν με το **τρέχον** on-chain `content_hash`. `GET`: δείχνει κείμενο μόνο όσο ταιριάζει ακόμα. |
| `/api/sessions/:session/qr` | Ο τρέχων κωδικός του QR. Μόνο για τον authority, και μόνο αν ο claim signer είναι ενεργός. |
| `/api/claim` | Κωδικός QR → wallet → session → rate limits → καταγραφή → prechecks → αποστολή μέσω ουράς, με top-up όπου χρειάζεται. Αν ο claim signer έχει κάτω από 0,5 SOL, απαντάει 503. |

Scripts του εκδότη: `set-claim-signer.ts`, `upload-meta.ts`, `show-qr.ts`, όλα με SIWS από keypair μέσω κοινής συνάρτησης στο `scripts/lib.ts`.

### Οθόνες (2γ)

| Οθόνη | Τι δείχνει |
| --- | --- |
| Explore | Events με μέσο όρο, sessions και αριθμό κριτικών. |
| Event / Session | Στατιστικά ανά session, φίλτρο, αποτύπωμα της περιγραφής, και την πύλη της κριτικής (μόνο με πιστοποίηση). Ο συγγραφέας μπορεί να αποσύρει την κριτική του (`close_review`). |
| Φόρμα κριτικής | Salt και hash στον browser, `write_review`, το κείμενο στο outbox μέχρι να το δεχτεί ο server, η δική σου κριτική φαίνεται αμέσως. |
| Πάνελ επαλήθευσης | 5 βήματα, όλα από το RPC: (1) η κριτική υπάρχει on-chain, (2) το hash του κειμένου ταιριάζει, (3) η πιστοποίηση είναι έγκυρη (αν ανακλήθηκε μετά την κριτική, δείχνει ⚠), (4) ο συγγραφέας δεν είναι ο εκδότης, (5) η αλυσίδα κριτική → session → event → εκδότης στέκει. |
| Προφίλ | Οι πιστοποιήσεις του wallet ανά εκδότη (οι ανακλημένες σημειώνονται) και οι κριτικές του. |
| Claim `/c/<session>.<κωδικός>` | Αν δεν υπάρχει wallet, «Open in Phantom». Μέσα στο Phantom: σύνδεση, Claim, polling μέχρι την επιβεβαίωση, και πόση ώρα πέρασε από το άνοιγμα. |

## Τι μάθαμε στη δοκιμή από κινητό

- **Domain του deeplink:** `phantom.com`, όχι `phantom.app`. Το λένε τα τρέχοντα docs και το παράδειγμα του Phantom Connect SDK.
- **Android:** το universal link σκέτο άνοιγε σελίδα στο Chrome αντί για το app. Η λύση είναι το `intent://` link με `package=app.phantom`. Στο iOS και παντού αλλού μένει το `https://` link.
- **Κωδικός 60 δευτερολέπτων:** ο κύκλος πέρασε με τον κωδικό σε ισχύ, αλλά ο ακριβής χρόνος σκανάρισμα → Claim δεν καταγράφηκε. Αν ο κωδικός λήξει, ο χρήστης σκανάρει το τρέχον QR ξανά μέσα από το Phantom.
- **Σφάλμα RPC ≠ «δεν έχεις πιστοποίηση»:** η πύλη της κριτικής δείχνει πλέον σφάλμα ανάγνωσης αν πέσει το RPC, αντί να λέει ψέματα ότι δεν υπάρχει πιστοποίηση.

## Νέοι περιορισμοί (ένας ανά γραμμή)

- Ο server δεν εφαρμόζει κανέναν κανόνα που δεν εφαρμόζει και το program. Τα prechecks του claim μόνο γλιτώνουν fees.
- Ο κωδικός του QR ισχύει 30–60 δευτερόλεπτα (τρέχον + προηγούμενο διάστημα των 30 δευτ.), και συγκρίνεται σε σταθερό χρόνο.
- Ο κωδικός του QR είναι δεμένος στο session: κωδικός ενός session δεν ανοίγει άλλο.
- Rate limit claim: 5 ανά wallet σε 10 λεπτά.
- Rate limit claim: `max_participants` + 20 ανά (IP, session) σε 10 λεπτά.
- Top-up 0,01 SOL μόνο αν το wallet έχει < 0,005 SOL, και μόνο μία φορά ανά wallet (μετράει μόνο αν η συναλλαγή επιβεβαιώθηκε).
- Τα claims σταματάνε (503) αν ο claim signer έχει < 0,5 SOL.
- Το `/api/claim` απαντάει μόνο αν ο on-chain claim signer του εκδότη είναι το κλειδί του server.
- Το `/api/sessions/:session/qr` απαντάει μόνο στον authority του εκδότη και μόνο με ενεργό claim signer.
- Το SIWS nonce είναι μίας χρήσης και λήγει σε 5 λεπτά. Το domain του μηνύματος πρέπει να είναι το host του request.
- Το cookie `proofly_auth` λήγει σε 8 ώρες και υπογράφεται με HMAC (`AUTH_SECRET`).
- Το `/api/meta` γράφει μόνο ο authority, και μόνο κείμενο που δίνει ακριβώς το on-chain `metadata_hash`.
- Το `/api/reviews` κρατάει κείμενο μόνο αν δίνει το τρέχον on-chain `content_hash`. Μια αφαίρεση από τον moderator μένει αφαίρεση.
- Το `GET /api/reviews` κρύβει κείμενο που δεν ταιριάζει πια με το on-chain hash.
- Η επαλήθευση διαβάζει κατευθείαν από το RPC, ποτέ από την cache του `/api/index`.
- Ο browser δέχεται μόνο αποκωδικοποιημένα accounts με owner το program μας και σωστό discriminator.
- Μόνο devnet: browser, server και scripts ελέγχουν ότι το hostname του RPC περιέχει `devnet`.
- Στον browser φτάνουν μόνο μεταβλητές `NEXT_PUBLIC_*`.
- Μία συναλλαγή τη φορά ανά instance του server. Retry με backoff στο 429.
- Συναλλαγές version 0, όχι v1 (συμβατότητα με το Phantom).
- Κριτική έως 1.000 χαρακτήρες, περιγραφή έως 2.000.
- Το «Open in Phantom» είναι link που πατάει ο χρήστης, ποτέ αυτόματο redirect. Android: `intent://` με `package=app.phantom`, αλλού `https://phantom.com/ul/browse/…`.

## Spec-checker

Αποτέλεσμα: η φάση είναι λειτουργικά πλήρης. Δεν βρέθηκε απόκλιση στα accounts, στο hash, στα routes ή στα secrets, ούτε κανόνας που τον επιβάλλει μόνο ο server. Must που λείπει: κανένα. Οι φωτογραφίες (Should) μεταφέρθηκαν στη Φάση 3, όπως προβλέπει το prompt: σειρά υλοποίησης, όχι cut.

Ευρήματα που μένουν ανοιχτά (απόφαση του Pana):

| Σοβαρότητα | Εύρημα |
| --- | --- |
| Μέτρια | Το top-up «μία φορά ανά wallet» δεν είναι ατομικό: δύο ταυτόχρονα claims του ίδιου wallet (δύο sessions ή δύο instances του Vercel) μπορεί να πάρουν δύο top-ups. Και ένα claim που μένει `pending` γράφεται με `topped_up = false`, ακόμα κι αν περάσει μετά. Το μετριάζει ο έλεγχος υπολοίπου (< 0,005 SOL). Αφορά μόνο devnet SOL, κανέναν κανόνα on-chain. |
| Χαμηλή | Το `GET /api/auth` γράφει ένα nonce σε κάθε request, χωρίς rate limit και χωρίς καθαρισμό των ληγμένων. |
| Χαμηλή | Η IP του rate limit βγαίνει από το πρώτο `x-forwarded-for`. Στο Vercel το βάζει η πλατφόρμα, αλλού θα μπορούσε να πλαστογραφηθεί. |
| Διαδικαστική | Το spec ζητάει δοκιμή της ροής του QR σε 2 κινητά. Έγινε σε ένα. Ο χρόνος σκανάρισμα → Claim δεν μετρήθηκε. |
