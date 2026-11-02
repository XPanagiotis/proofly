# Φάση 2: Server και βασικές οθόνες (Κυριακή 1/11 – Δευτέρα 2/11)

> Θα ξαναδούμε αυτό το αρχείο στο τέλος της Φάσης 1, γιατί μπορεί να αλλάξει από όσα μάθουμε εκεί.
> Τρέξε `/clear` πριν από κάθε υπο-βήμα.

Διάβασε από το `docs/spec.md` τις ενότητες «Off-chain server», «Αποτυπώματα και επαλήθευση», «Frontend», «Ροές χρήστη» (Β, Δ, Ε) και «Μη λειτουργικές απαιτήσεις». Πριν γράψεις κώδικα για το Supabase, το Next.js ή το QR, έλεγξε τα επίσημα docs για τις τρέχουσες εκδόσεις.

## 2α. Βάση και hash

**Supabase:**
- Γράψε migration SQL με τους πίνακες `meta`, `photos`, `reviews` και `claims`, όπως τους ορίζει το spec.
- Φτιάξε ένα bucket στο Storage για τις φωτογραφίες.
- Ο server χρησιμοποιεί μόνο το secret key, και μόνο μέσα σε route handlers.

**Hash:**
- Γράψε το `app/lib/hash.ts`, με tests που περνάνε και σε Node και σε browser.
- Δοκίμασε ελληνικό κείμενο με τόνους σε δύο μορφές Unicode. Πρέπει να βγάζουν το ίδιο hash μετά το NFC.

Τα κλειδιά τα βάζω εγώ στο `.env.local`. Εσύ μου λες μόνο ποια χρειάζονται.

## 2β. API

- `/api/auth`: Sign In With Solana, με nonce μίας χρήσης και cookie 8 ωρών.
- `/api/index`: δεδομένα από το blockchain, με cache 10 δευτερολέπτων.
- `/api/meta/:account`
- `/api/reviews`: idempotent, δηλαδή αν σταλεί δύο φορές το αποτέλεσμα είναι το ίδιο.
- `/api/sessions/:session/qr`
- `/api/claim`:
  - κωδικός HMAC (Hash-based Message Authentication Code) σε παράθυρο 30 δευτερολέπτων, που ισχύει έως 60;
  - rate limit ανά IP και ανά wallet;
  - ουρά για τις συναλλαγές;
  - top-up μόνο αν το wallet έχει λιγότερο από 0,005 SOL, και μία φορά ανά wallet.

**Ο claim signer:**
- Είναι νέο keypair, που φτιάχνω εγώ με `solana-keygen` **έξω από το repo**.
- Μπαίνει στο `.env.local` και στο Vercel.
- Αν το υπόλοιπό του πέσει κάτω από 0,5 SOL, τα claims σταματάνε.

Κάθε route handler χρειάζεται ένα test για το πιο σημαντικό σενάριο αποτυχίας του.

## 2γ. Οθόνες

Explore, Event, Session, φόρμα κριτικής, πάνελ επαλήθευσης, προφίλ και claim, με «Open in Phantom». Το UI είναι στα αγγλικά και σχεδιασμένο πρώτα για κινητό. Ως οπτικό οδηγό χρησιμοποίησε το prototype.

Η επαλήθευση διαβάζει κατευθείαν από το RPC, όχι από το cache.

## Τελειώνει όταν

Ο πλήρης κύκλος δουλεύει από κινητό, μέσα στον browser του Phantom, στο devnet: QR → claim → κριτική → επαλήθευση.

Στο τέλος: `spec-checker`, το `docs/lessons/phase-2.md`, και commit.
