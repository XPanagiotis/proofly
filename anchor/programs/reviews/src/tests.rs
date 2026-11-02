#[cfg(test)]
mod tests {
    use crate::constants::*;
    use crate::state::*;
    use crate::ID as PROGRAM_ID;
    use anchor_lang::{
        system_program, AccountDeserialize, InstructionData, Space, ToAccountMetas,
    };
    use litesvm::LiteSVM;
    use solana_sdk::{
        instruction::{Instruction, InstructionError},
        pubkey::Pubkey,
        signature::Keypair,
        signer::Signer,
        transaction::{Transaction, TransactionError},
    };
    use solana_sdk::clock::Clock;

    const DISC: usize = 8;
    const LAMPORTS_PER_SOL: u64 = 1_000_000_000;

    // Error codes. Custom program errors are 6000 + index (error.rs).
    const NAME_TOO_LONG: u32 = 6000;
    const NOT_RECURRING: u32 = 6001;
    const INVALID_WINDOW: u32 = 6002;
    const INVALID_CAP: u32 = 6003;
    const EVENT_ISSUER_MISMATCH: u32 = 6004;
    const UNAUTHORIZED_ISSUER: u32 = 6005;
    const SESSION_ISSUER_MISMATCH: u32 = 6006;
    const CLAIM_WINDOW_CLOSED: u32 = 6007;
    const SESSION_FULL: u32 = 6008;
    const CREDENTIAL_REVOKED: u32 = 6009;
    const INVALID_RATING: u32 = 6010;
    const SELF_REVIEW: u32 = 6011;
    const INVALID_LEVEL: u32 = 6012;
    // Anchor built-ins: ErrorCode::ConstraintSeeds, ErrorCode::AccountNotInitialized
    const CONSTRAINT_SEEDS: u32 = 2006;
    const ACCOUNT_NOT_INITIALIZED: u32 = 3012;
    // Anchor built-in: ErrorCode::ConstraintHasOne
    const CONSTRAINT_HAS_ONE: u32 = 2001;
    // System Program: SystemError::AccountAlreadyInUse
    const ALREADY_IN_USE: u32 = 0;

    // ---------- harness ----------

    fn setup() -> LiteSVM {
        let mut svm = LiteSVM::new();
        let bytes = include_bytes!("../../../target/deploy/reviews.so");
        svm.add_program(PROGRAM_ID, bytes).unwrap();
        svm
    }

    fn funded(svm: &mut LiteSVM) -> Keypair {
        let kp = Keypair::new();
        svm.airdrop(&kp.pubkey(), 10 * LAMPORTS_PER_SOL).unwrap();
        kp
    }

    fn send(
        svm: &mut LiteSVM,
        ixs: &[Instruction],
        payer: &Keypair,
        signers: &[&Keypair],
    ) -> Result<(), TransactionError> {
        svm.expire_blockhash();
        let tx = Transaction::new_signed_with_payer(
            ixs,
            Some(&payer.pubkey()),
            signers,
            svm.latest_blockhash(),
        );
        svm.send_transaction(tx).map(|_| ()).map_err(|e| e.err)
    }

    /// Asserts the transaction failed in instruction `ix_index` with this exact custom code.
    fn assert_custom(res: Result<(), TransactionError>, ix_index: u8, code: u32) {
        assert_eq!(
            res,
            Err(TransactionError::InstructionError(
                ix_index,
                InstructionError::Custom(code)
            )),
        );
    }

    /// Like `send`, but on failure also returns the program logs.
    fn send_logged(
        svm: &mut LiteSVM,
        ixs: &[Instruction],
        payer: &Keypair,
        signers: &[&Keypair],
    ) -> Result<(), (TransactionError, Vec<String>)> {
        svm.expire_blockhash();
        let tx = Transaction::new_signed_with_payer(
            ixs,
            Some(&payer.pubkey()),
            signers,
            svm.latest_blockhash(),
        );
        svm.send_transaction(tx).map(|_| ()).map_err(|e| (e.err, e.meta.logs))
    }

    /// Asserts ConstraintHasOne (2001) in instruction 0, raised on `account`.
    /// Several has_one checks share code 2001; the Anchor log names the account.
    fn assert_has_one(res: Result<(), (TransactionError, Vec<String>)>, account: &str) {
        let (err, logs) = res.expect_err("expected ConstraintHasOne, got success");
        assert_eq!(
            err,
            TransactionError::InstructionError(0, InstructionError::Custom(CONSTRAINT_HAS_ONE)),
        );
        let needle = format!("caused by account: {account}.");
        assert!(
            logs.iter().any(|l| l.contains(&needle) && l.contains("ConstraintHasOne")),
            "no log with `{needle}` and ConstraintHasOne in {logs:#?}",
        );
    }

    fn fetch<T: AccountDeserialize>(svm: &LiteSVM, address: &Pubkey) -> T {
        let account = svm.get_account(address).expect("account missing");
        T::try_deserialize(&mut account.data.as_slice()).unwrap()
    }

    /// Sets the on-chain clock (Clock sysvar) to `unix_timestamp`. No real waiting.
    fn set_clock(svm: &mut LiteSVM, unix_timestamp: i64) {
        let mut clock: Clock = svm.get_sysvar();
        clock.unix_timestamp = unix_timestamp;
        svm.set_sysvar(&clock);
    }

    // ---------- PDAs ----------

    fn issuer_pda(creator: &Pubkey) -> (Pubkey, u8) {
        Pubkey::find_program_address(&[ISSUER_SEED, creator.as_ref()], &PROGRAM_ID)
    }

    fn event_pda(issuer: &Pubkey, event_id: u64) -> (Pubkey, u8) {
        Pubkey::find_program_address(&[EVENT_SEED, issuer.as_ref(), &event_id.to_le_bytes()], &PROGRAM_ID)
    }

    fn session_pda(event: &Pubkey, session_id: u64) -> (Pubkey, u8) {
        Pubkey::find_program_address(&[SESSION_SEED, event.as_ref(), &session_id.to_le_bytes()], &PROGRAM_ID)
    }

    fn topic_pda(issuer: &Pubkey, topic_id: u64) -> (Pubkey, u8) {
        Pubkey::find_program_address(&[TOPIC_SEED, issuer.as_ref(), &topic_id.to_le_bytes()], &PROGRAM_ID)
    }

    fn credential_pda(scope: &Pubkey, holder: &Pubkey, kind: CredentialKind) -> (Pubkey, u8) {
        Pubkey::find_program_address(
            &[CREDENTIAL_SEED, scope.as_ref(), holder.as_ref(), &kind.seed()],
            &PROGRAM_ID,
        )
    }

    fn review_pda(session: &Pubkey, author: &Pubkey) -> (Pubkey, u8) {
        Pubkey::find_program_address(&[REVIEW_SEED, session.as_ref(), author.as_ref()], &PROGRAM_ID)
    }

    // ---------- instruction builders ----------

    fn ix_init_issuer(creator: &Pubkey, name: &str) -> Instruction {
        Instruction {
            program_id: PROGRAM_ID,
            accounts: crate::accounts::InitIssuer {
                issuer: issuer_pda(creator).0,
                creator: *creator,
                system_program: system_program::ID,
            }
            .to_account_metas(None),
            data: crate::instruction::InitIssuer {
                name: name.to_string(),
            }
            .data(),
        }
    }

    fn ix_set_claim_signer(issuer: &Pubkey, authority: &Pubkey, claim_signer: Option<Pubkey>) -> Instruction {
        Instruction {
            program_id: PROGRAM_ID,
            accounts: crate::accounts::SetClaimSigner {
                issuer: *issuer,
                authority: *authority,
            }
            .to_account_metas(None),
            data: crate::instruction::SetClaimSigner { claim_signer }.data(),
        }
    }

    fn ix_create_event(
        issuer: &Pubkey,
        authority: &Pubkey,
        event_id: u64,
        kind: EventKind,
        name: &str,
        recurring: bool,
    ) -> Instruction {
        Instruction {
            program_id: PROGRAM_ID,
            accounts: crate::accounts::CreateEvent {
                issuer: *issuer,
                event: event_pda(issuer, event_id).0,
                authority: *authority,
                system_program: system_program::ID,
            }
            .to_account_metas(None),
            data: crate::instruction::CreateEvent {
                event_id,
                kind,
                name: name.to_string(),
                metadata_hash: [7u8; 32],
                recurring,
            }
            .data(),
        }
    }

    const T0: i64 = 1_800_000_000;
    const DAY: i64 = 86_400;

    #[derive(Clone)]
    struct SessionArgs {
        session_id: u64,
        place: String,
        claim_start: i64,
        claim_end: i64,
        max_participants: u32,
    }

    impl SessionArgs {
        fn new(session_id: u64) -> Self {
            Self {
                session_id,
                place: "Πάτμος".to_string(),
                claim_start: T0 - 3_600,
                claim_end: T0 + DAY,
                max_participants: 50,
            }
        }
    }

    fn ix_create_session(issuer: &Pubkey, event: &Pubkey, authority: &Pubkey, a: &SessionArgs) -> Instruction {
        Instruction {
            program_id: PROGRAM_ID,
            accounts: crate::accounts::CreateSession {
                issuer: *issuer,
                event: *event,
                session: session_pda(event, a.session_id).0,
                authority: *authority,
                system_program: system_program::ID,
            }
            .to_account_metas(None),
            data: crate::instruction::CreateSession {
                session_id: a.session_id,
                starts_at: T0,
                place: a.place.clone(),
                metadata_hash: [9u8; 32],
                claim_start: a.claim_start,
                claim_end: a.claim_end,
                max_participants: a.max_participants,
            }
            .data(),
        }
    }

    /// Issuer + one event. Returns (authority, issuer PDA, event PDA).
    fn new_event(svm: &mut LiteSVM, recurring: bool) -> (Keypair, Pubkey, Pubkey) {
        let (authority, issuer) = new_issuer(svm, "IslandDAO");
        let ix = ix_create_event(&issuer, &authority.pubkey(), 1, EventKind::Workshop, "Anchor 101", recurring);
        assert_eq!(send(svm, &[ix], &authority, &[&authority]), Ok(()));
        (authority, issuer, event_pda(&issuer, 1).0)
    }

    /// Sends create_session and returns the result.
    fn try_session(svm: &mut LiteSVM, authority: &Keypair, issuer: &Pubkey, event: &Pubkey, a: &SessionArgs) -> Result<(), TransactionError> {
        let ix = ix_create_session(issuer, event, &authority.pubkey(), a);
        send(svm, &[ix], authority, &[authority])
    }

    /// Creates an issuer for a fresh funded creator. Returns (creator, issuer PDA).
    fn new_issuer(svm: &mut LiteSVM, name: &str) -> (Keypair, Pubkey) {
        let creator = funded(svm);
        let res = send(svm, &[ix_init_issuer(&creator.pubkey(), name)], &creator, &[&creator]);
        assert_eq!(res, Ok(()));
        let pda = issuer_pda(&creator.pubkey()).0;
        (creator, pda)
    }

    fn ix_issue_credential(issuer: &Pubkey, session: &Pubkey, signer: &Pubkey, holder: &Pubkey) -> Instruction {
        Instruction {
            program_id: PROGRAM_ID,
            accounts: crate::accounts::IssueCredential {
                issuer: *issuer,
                session: *session,
                signer: *signer,
                holder: *holder,
                credential: credential_pda(session, holder, CredentialKind::Participation).0,
                system_program: system_program::ID,
            }
            .to_account_metas(None),
            data: crate::instruction::IssueCredential {}.data(),
        }
    }

    const CONTENT_HASH: [u8; 32] = [42u8; 32];

    /// write_review with an explicit credential account, so tests can pass a wrong one.
    fn ix_write_review(issuer: &Pubkey, session: &Pubkey, credential: &Pubkey, author: &Pubkey, rating: u8) -> Instruction {
        Instruction {
            program_id: PROGRAM_ID,
            accounts: crate::accounts::WriteReview {
                issuer: *issuer,
                session: *session,
                credential: *credential,
                review: review_pda(session, author).0,
                author: *author,
                system_program: system_program::ID,
            }
            .to_account_metas(None),
            data: crate::instruction::WriteReview {
                content_hash: CONTENT_HASH,
                rating,
            }
            .data(),
        }
    }

    fn ix_close_review(review: &Pubkey, author: &Pubkey) -> Instruction {
        Instruction {
            program_id: PROGRAM_ID,
            accounts: crate::accounts::CloseReview {
                review: *review,
                author: *author,
            }
            .to_account_metas(None),
            data: crate::instruction::CloseReview {}.data(),
        }
    }

    /// Sends write_review with the author's own Participation credential for this session.
    fn try_review(svm: &mut LiteSVM, issuer: &Pubkey, session: &Pubkey, author: &Keypair, rating: u8) -> Result<(), TransactionError> {
        let credential = credential_pda(session, &author.pubkey(), CredentialKind::Participation).0;
        let ix = ix_write_review(issuer, session, &credential, &author.pubkey(), rating);
        send(svm, &[ix], author, &[author])
    }

    /// A funded participant holding a Participation credential for `f.session`.
    fn participant(svm: &mut LiteSVM, f: &Fixture) -> Keypair {
        let p = funded(svm);
        assert_eq!(try_issue(svm, &f.issuer, &f.session, &f.authority, &p.pubkey()), Ok(()));
        p
    }

    /// Issuer + recurring event + session 1 (window T0-1h..T0+1d, 50 seats).
    /// The clock is set to T0, inside the window.
    struct Fixture {
        authority: Keypair,
        issuer: Pubkey,
        event: Pubkey,
        session: Pubkey,
    }

    fn fixture(svm: &mut LiteSVM) -> Fixture {
        fixture_with(svm, SessionArgs::new(1))
    }

    fn fixture_with(svm: &mut LiteSVM, a: SessionArgs) -> Fixture {
        set_clock(svm, T0);
        let (authority, issuer, event) = new_event(svm, true);
        assert_eq!(try_session(svm, &authority, &issuer, &event, &a), Ok(()));
        let session = session_pda(&event, a.session_id).0;
        Fixture { authority, issuer, event, session }
    }

    /// Sends issue_credential signed (and paid) by `signer`.
    fn try_issue(svm: &mut LiteSVM, issuer: &Pubkey, session: &Pubkey, signer: &Keypair, holder: &Pubkey) -> Result<(), TransactionError> {
        let ix = ix_issue_credential(issuer, session, &signer.pubkey(), holder);
        send(svm, &[ix], signer, &[signer])
    }

    fn ix_create_topic(issuer: &Pubkey, authority: &Pubkey, topic_id: u64, name: &str) -> Instruction {
        Instruction {
            program_id: PROGRAM_ID,
            accounts: crate::accounts::CreateTopic {
                issuer: *issuer,
                topic: topic_pda(issuer, topic_id).0,
                authority: *authority,
                system_program: system_program::ID,
            }
            .to_account_metas(None),
            data: crate::instruction::CreateTopic {
                topic_id,
                name: name.to_string(),
            }
            .data(),
        }
    }

    /// Creates topic `topic_id` for this issuer. Returns the topic PDA.
    fn new_topic(svm: &mut LiteSVM, authority: &Keypair, issuer: &Pubkey, topic_id: u64) -> Pubkey {
        let ix = ix_create_topic(issuer, &authority.pubkey(), topic_id, "Solana development");
        assert_eq!(send(svm, &[ix], authority, &[authority]), Ok(()));
        topic_pda(issuer, topic_id).0
    }

    fn ix_issue_expertise(issuer: &Pubkey, topic: &Pubkey, authority: &Pubkey, holder: &Pubkey, level: u8) -> Instruction {
        Instruction {
            program_id: PROGRAM_ID,
            accounts: crate::accounts::IssueExpertise {
                issuer: *issuer,
                topic: *topic,
                authority: *authority,
                holder: *holder,
                credential: credential_pda(topic, holder, CredentialKind::Expertise).0,
                system_program: system_program::ID,
            }
            .to_account_metas(None),
            data: crate::instruction::IssueExpertise { level }.data(),
        }
    }

    fn ix_revoke_credential(issuer: &Pubkey, credential: &Pubkey, authority: &Pubkey) -> Instruction {
        Instruction {
            program_id: PROGRAM_ID,
            accounts: crate::accounts::RevokeCredential {
                issuer: *issuer,
                credential: *credential,
                authority: *authority,
            }
            .to_account_metas(None),
            data: crate::instruction::RevokeCredential {}.data(),
        }
    }

    // ---------- layout ----------

    #[test]
    fn account_sizes_match_spec() {
        assert_eq!(DISC + Issuer::INIT_SPACE, 160);
        assert_eq!(DISC + Event::INIT_SPACE, 151);
        assert_eq!(DISC + Session::INIT_SPACE, 197);
        assert_eq!(DISC + Topic::INIT_SPACE, 103);
        assert_eq!(DISC + Credential::INIT_SPACE, 124);
        assert_eq!(DISC + Review::INIT_SPACE, 178);
    }

    #[test]
    fn enum_indices_are_locked() {
        assert_eq!(EventKind::Workshop as u8, 0);
        assert_eq!(EventKind::Talk as u8, 1);
        assert_eq!(EventKind::Meetup as u8, 2);
        assert_eq!(EventKind::Course as u8, 3);
        assert_eq!(EventKind::Conference as u8, 4);
        assert_eq!(CredentialKind::Participation.seed(), [0]);
        assert_eq!(CredentialKind::Expertise.seed(), [1]);
        // Borsh index == seed byte
        let mut bytes = Vec::new();
        anchor_lang::AnchorSerialize::serialize(&CredentialKind::Expertise, &mut bytes).unwrap();
        assert_eq!(bytes, vec![1]);
    }

    // ---------- init_issuer ----------

    #[test]
    fn init_issuer_ok() {
        let mut svm = setup();
        let creator = funded(&mut svm);

        let res = send(&mut svm, &[ix_init_issuer(&creator.pubkey(), "IslandDAO")], &creator, &[&creator]);
        assert_eq!(res, Ok(()));

        let (pda, bump) = issuer_pda(&creator.pubkey());
        let raw = svm.get_account(&pda).unwrap();
        assert_eq!(raw.owner, PROGRAM_ID);
        assert_eq!(raw.data.len(), 160);

        let issuer: Issuer = fetch(&svm, &pda);
        assert_eq!(issuer.creator, creator.pubkey());
        assert_eq!(issuer.authority, creator.pubkey());
        assert_eq!(issuer.claim_signer, None);
        assert_eq!(issuer.name, "IslandDAO");
        assert_eq!(issuer.bump, bump);
    }

    #[test]
    fn init_issuer_greek_name_50_bytes_ok() {
        let mut svm = setup();
        let creator = funded(&mut svm);
        let name = "α".repeat(25); // 25 chars, 50 bytes: exactly the limit
        assert_eq!(name.len(), 50);

        let res = send(&mut svm, &[ix_init_issuer(&creator.pubkey(), &name)], &creator, &[&creator]);
        assert_eq!(res, Ok(()));
    }

    #[test]
    fn init_issuer_greek_name_52_bytes_fails_name_too_long() {
        let mut svm = setup();
        let creator = funded(&mut svm);
        let name = "α".repeat(26); // 26 chars, but 52 bytes
        assert_eq!(name.chars().count(), 26);
        assert_eq!(name.len(), 52);

        let res = send(&mut svm, &[ix_init_issuer(&creator.pubkey(), &name)], &creator, &[&creator]);
        assert_custom(res, 0, NAME_TOO_LONG);
    }

    #[test]
    fn init_issuer_twice_fails_already_in_use() {
        let mut svm = setup();
        let creator = funded(&mut svm);

        let first = send(&mut svm, &[ix_init_issuer(&creator.pubkey(), "A")], &creator, &[&creator]);
        assert_eq!(first, Ok(()));

        let second = send(&mut svm, &[ix_init_issuer(&creator.pubkey(), "B")], &creator, &[&creator]);
        assert_custom(second, 0, ALREADY_IN_USE);

        let issuer: Issuer = fetch(&svm, &issuer_pda(&creator.pubkey()).0);
        assert_eq!(issuer.name, "A");
    }

    // ---------- set_claim_signer ----------

    #[test]
    fn set_claim_signer_some_then_none_ok() {
        let mut svm = setup();
        let (authority, issuer) = new_issuer(&mut svm, "IslandDAO");
        let signer = Keypair::new();

        let res = send(&mut svm, &[ix_set_claim_signer(&issuer, &authority.pubkey(), Some(signer.pubkey()))], &authority, &[&authority]);
        assert_eq!(res, Ok(()));
        let acc: Issuer = fetch(&svm, &issuer);
        assert_eq!(acc.claim_signer, Some(signer.pubkey()));

        let res = send(&mut svm, &[ix_set_claim_signer(&issuer, &authority.pubkey(), None)], &authority, &[&authority]);
        assert_eq!(res, Ok(()));
        let acc: Issuer = fetch(&svm, &issuer);
        assert_eq!(acc.claim_signer, None);
        // nothing else changed
        assert_eq!(acc.authority, authority.pubkey());
        assert_eq!(acc.name, "IslandDAO");
    }

    #[test]
    fn set_claim_signer_by_non_authority_fails_has_one() {
        let mut svm = setup();
        let (_authority, issuer) = new_issuer(&mut svm, "IslandDAO");
        let attacker = funded(&mut svm);

        let res = send(&mut svm, &[ix_set_claim_signer(&issuer, &attacker.pubkey(), Some(attacker.pubkey()))], &attacker, &[&attacker]);
        assert_custom(res, 0, CONSTRAINT_HAS_ONE);

        let acc: Issuer = fetch(&svm, &issuer);
        assert_eq!(acc.claim_signer, None);
    }

    #[test]
    fn claim_signer_cannot_set_claim_signer() {
        // The claim signer is not the authority: it cannot replace or re-enable itself.
        let mut svm = setup();
        let (authority, issuer) = new_issuer(&mut svm, "IslandDAO");
        let signer = funded(&mut svm);
        let res = send(&mut svm, &[ix_set_claim_signer(&issuer, &authority.pubkey(), Some(signer.pubkey()))], &authority, &[&authority]);
        assert_eq!(res, Ok(()));

        let other = Keypair::new();
        let res = send(&mut svm, &[ix_set_claim_signer(&issuer, &signer.pubkey(), Some(other.pubkey()))], &signer, &[&signer]);
        assert_custom(res, 0, CONSTRAINT_HAS_ONE);
    }

    // ---------- create_event ----------

    #[test]
    fn create_event_ok() {
        let mut svm = setup();
        let (authority, issuer) = new_issuer(&mut svm, "IslandDAO");

        let ix = ix_create_event(&issuer, &authority.pubkey(), 42, EventKind::Conference, "Demo Day", true);
        assert_eq!(send(&mut svm, &[ix], &authority, &[&authority]), Ok(()));

        let (pda, bump) = event_pda(&issuer, 42);
        assert_eq!(svm.get_account(&pda).unwrap().data.len(), 151);
        let ev: Event = fetch(&svm, &pda);
        assert_eq!(ev.issuer, issuer);
        assert_eq!(ev.event_id, 42);
        assert_eq!(ev.kind, EventKind::Conference);
        assert!(ev.recurring);
        assert_eq!(ev.name, "Demo Day");
        assert_eq!(ev.metadata_hash, [7u8; 32]);
        assert_eq!(ev.bump, bump);
        // memcmp: issuer @8
        let raw = svm.get_account(&pda).unwrap().data;
        assert_eq!(&raw[8..40], issuer.as_ref());
    }

    #[test]
    fn create_event_name_64_bytes_ok_65_fails_name_too_long() {
        let mut svm = setup();
        let (authority, issuer) = new_issuer(&mut svm, "IslandDAO");

        let ok = ix_create_event(&issuer, &authority.pubkey(), 1, EventKind::Talk, &"α".repeat(32), true);
        assert_eq!(send(&mut svm, &[ok], &authority, &[&authority]), Ok(()));

        let long = format!("{}a", "α".repeat(32)); // 65 bytes
        let bad = ix_create_event(&issuer, &authority.pubkey(), 2, EventKind::Talk, &long, true);
        assert_custom(send(&mut svm, &[bad], &authority, &[&authority]), 0, NAME_TOO_LONG);
    }

    #[test]
    fn create_event_by_non_authority_fails_has_one() {
        let mut svm = setup();
        let (_authority, issuer) = new_issuer(&mut svm, "IslandDAO");
        let attacker = funded(&mut svm);

        let ix = ix_create_event(&issuer, &attacker.pubkey(), 1, EventKind::Meetup, "Fake", true);
        assert_custom(send(&mut svm, &[ix], &attacker, &[&attacker]), 0, CONSTRAINT_HAS_ONE);
        assert!(svm.get_account(&event_pda(&issuer, 1).0).is_none());
    }

    #[test]
    fn create_event_same_id_twice_fails_already_in_use() {
        let mut svm = setup();
        let (authority, issuer) = new_issuer(&mut svm, "IslandDAO");

        let a = ix_create_event(&issuer, &authority.pubkey(), 5, EventKind::Workshop, "A", false);
        assert_eq!(send(&mut svm, &[a], &authority, &[&authority]), Ok(()));
        let b = ix_create_event(&issuer, &authority.pubkey(), 5, EventKind::Workshop, "B", false);
        assert_custom(send(&mut svm, &[b], &authority, &[&authority]), 0, ALREADY_IN_USE);
    }

    // ---------- create_session ----------

    #[test]
    fn create_session_ok_on_recurring_event() {
        let mut svm = setup();
        let (authority, issuer, event) = new_event(&mut svm, true);

        for id in [1u64, 2] {
            assert_eq!(try_session(&mut svm, &authority, &issuer, &event, &SessionArgs::new(id)), Ok(()));
        }

        let (pda, bump) = session_pda(&event, 2);
        let raw = svm.get_account(&pda).unwrap().data;
        assert_eq!(raw.len(), 197);
        // memcmp: event @8, issuer @40
        assert_eq!(&raw[8..40], event.as_ref());
        assert_eq!(&raw[40..72], issuer.as_ref());

        let s: Session = fetch(&svm, &pda);
        assert_eq!(s.event, event);
        assert_eq!(s.issuer, issuer);
        assert_eq!(s.session_id, 2);
        assert_eq!(s.starts_at, T0);
        assert_eq!(s.place, "Πάτμος");
        assert_eq!(s.metadata_hash, [9u8; 32]);
        assert_eq!(s.claim_start, T0 - 3_600);
        assert_eq!(s.claim_end, T0 + DAY);
        assert_eq!(s.max_participants, 50);
        assert_eq!(s.issued_count, 0);
        assert_eq!(s.bump, bump);
    }

    #[test]
    fn non_recurring_event_and_session_1_in_one_transaction_ok() {
        let mut svm = setup();
        let (authority, issuer) = new_issuer(&mut svm, "IslandDAO");
        let event = event_pda(&issuer, 9).0;

        let ixs = [
            ix_create_event(&issuer, &authority.pubkey(), 9, EventKind::Talk, "Keynote", false),
            ix_create_session(&issuer, &event, &authority.pubkey(), &SessionArgs::new(1)),
        ];
        assert_eq!(send(&mut svm, &ixs, &authority, &[&authority]), Ok(()));

        let ev: Event = fetch(&svm, &event);
        assert!(!ev.recurring);
        let s: Session = fetch(&svm, &session_pda(&event, 1).0);
        assert_eq!(s.event, event);
        assert_eq!(s.session_id, 1);
    }

    /// Spec failure test 18
    #[test]
    fn t18_second_session_on_non_recurring_event_fails_not_recurring() {
        let mut svm = setup();
        let (authority, issuer, event) = new_event(&mut svm, false);

        assert_eq!(try_session(&mut svm, &authority, &issuer, &event, &SessionArgs::new(1)), Ok(()));
        let res = try_session(&mut svm, &authority, &issuer, &event, &SessionArgs::new(2));
        assert_custom(res, 0, NOT_RECURRING);
    }

    /// Spec failure test 13: authority A signs with its own issuer A, but passes an event of issuer B.
    #[test]
    fn t13_session_on_event_of_other_issuer_fails_event_issuer_mismatch() {
        let mut svm = setup();
        let (authority_a, issuer_a) = new_issuer(&mut svm, "A");
        let (_authority_b, _issuer_b, event_b) = new_event(&mut svm, true);

        let res = try_session(&mut svm, &authority_a, &issuer_a, &event_b, &SessionArgs::new(1));
        assert_custom(res, 0, EVENT_ISSUER_MISMATCH);
        assert!(svm.get_account(&session_pda(&event_b, 1).0).is_none());
    }

    #[test]
    fn create_session_by_non_authority_fails_has_one() {
        let mut svm = setup();
        let (_authority, issuer, event) = new_event(&mut svm, true);
        let attacker = funded(&mut svm);

        let res = try_session(&mut svm, &attacker, &issuer, &event, &SessionArgs::new(1));
        assert_custom(res, 0, CONSTRAINT_HAS_ONE);
    }

    /// Spec failure test 19, plus the exact 7-day boundary.
    #[test]
    fn t19_invalid_window_fails_and_exact_7_days_ok() {
        let mut svm = setup();
        let (authority, issuer, event) = new_event(&mut svm, true);

        let bad = [
            (T0, T0),                // claim_end == claim_start
            (T0, T0 - 1),            // claim_end < claim_start
            (T0, T0 + 7 * DAY + 1),  // longer than 7 days
            (i64::MIN, i64::MAX),    // claim_end - claim_start overflows
        ];
        for (i, (start, end)) in bad.into_iter().enumerate() {
            let mut a = SessionArgs::new(10 + i as u64);
            a.claim_start = start;
            a.claim_end = end;
            assert_custom(try_session(&mut svm, &authority, &issuer, &event, &a), 0, INVALID_WINDOW);
        }

        let mut a = SessionArgs::new(1);
        a.claim_start = T0;
        a.claim_end = T0 + 7 * DAY; // exactly 7 × 86400
        assert_eq!(try_session(&mut svm, &authority, &issuer, &event, &a), Ok(()));
    }

    #[test]
    fn invalid_cap_0_and_1001_fail_1_and_1000_ok() {
        let mut svm = setup();
        let (authority, issuer, event) = new_event(&mut svm, true);

        for (id, cap) in [(1u64, 0u32), (2, 1001)] {
            let mut a = SessionArgs::new(id);
            a.max_participants = cap;
            assert_custom(try_session(&mut svm, &authority, &issuer, &event, &a), 0, INVALID_CAP);
        }
        for (id, cap) in [(3u64, 1u32), (4, 1000)] {
            let mut a = SessionArgs::new(id);
            a.max_participants = cap;
            assert_eq!(try_session(&mut svm, &authority, &issuer, &event, &a), Ok(()));
        }
    }

    #[test]
    fn place_48_bytes_ok_49_fails_name_too_long() {
        let mut svm = setup();
        let (authority, issuer, event) = new_event(&mut svm, true);

        let mut a = SessionArgs::new(1);
        a.place = "α".repeat(24); // 48 bytes
        assert_eq!(try_session(&mut svm, &authority, &issuer, &event, &a), Ok(()));

        let mut a = SessionArgs::new(2);
        a.place = format!("{}a", "α".repeat(24)); // 49 bytes
        assert_custom(try_session(&mut svm, &authority, &issuer, &event, &a), 0, NAME_TOO_LONG);
    }

    // ---------- issue_credential ----------

    #[test]
    fn issue_credential_by_authority_ok() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        let holder = Pubkey::new_unique();

        assert_eq!(try_issue(&mut svm, &f.issuer, &f.session, &f.authority, &holder), Ok(()));

        let (pda, bump) = credential_pda(&f.session, &holder, CredentialKind::Participation);
        let c: Credential = fetch(&svm, &pda);
        assert_eq!(c.issuer, f.issuer);
        assert_eq!(c.scope, f.session);
        assert_eq!(c.holder, holder);
        assert_eq!(c.kind, CredentialKind::Participation);
        assert_eq!(c.level, 0);
        assert_eq!(c.issued_at, T0);
        assert!(!c.revoked);
        assert_eq!(c.revoked_at, 0);
        assert_eq!(c.bump, bump);

        let s: Session = fetch(&svm, &f.session);
        assert_eq!(s.issued_count, 1);
    }

    #[test]
    fn issue_credential_by_claim_signer_ok() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        let claim_signer = funded(&mut svm);
        let ix = ix_set_claim_signer(&f.issuer, &f.authority.pubkey(), Some(claim_signer.pubkey()));
        assert_eq!(send(&mut svm, &[ix], &f.authority, &[&f.authority]), Ok(()));

        let holder = Pubkey::new_unique();
        assert_eq!(try_issue(&mut svm, &f.issuer, &f.session, &claim_signer, &holder), Ok(()));
        let s: Session = fetch(&svm, &f.session);
        assert_eq!(s.issued_count, 1);
    }

    #[test]
    fn issue_credential_twice_same_holder_fails_already_in_use() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        let holder = Pubkey::new_unique();
        assert_eq!(try_issue(&mut svm, &f.issuer, &f.session, &f.authority, &holder), Ok(()));
        assert_custom(try_issue(&mut svm, &f.issuer, &f.session, &f.authority, &holder), 0, ALREADY_IN_USE);
    }

    #[test]
    fn t09_issue_by_stranger_fails_unauthorized_issuer() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        let stranger = funded(&mut svm);
        let res = try_issue(&mut svm, &f.issuer, &f.session, &stranger, &Pubkey::new_unique());
        assert_custom(res, 0, UNAUTHORIZED_ISSUER);
    }

    #[test]
    fn t11_old_claim_signer_after_set_none_fails_unauthorized_issuer() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        let claim_signer = funded(&mut svm);
        let ix = ix_set_claim_signer(&f.issuer, &f.authority.pubkey(), Some(claim_signer.pubkey()));
        assert_eq!(send(&mut svm, &[ix], &f.authority, &[&f.authority]), Ok(()));
        assert_eq!(try_issue(&mut svm, &f.issuer, &f.session, &claim_signer, &Pubkey::new_unique()), Ok(()));

        let ix = ix_set_claim_signer(&f.issuer, &f.authority.pubkey(), None);
        assert_eq!(send(&mut svm, &[ix], &f.authority, &[&f.authority]), Ok(()));

        let res = try_issue(&mut svm, &f.issuer, &f.session, &claim_signer, &Pubkey::new_unique());
        assert_custom(res, 0, UNAUTHORIZED_ISSUER);
    }

    #[test]
    fn t12_issue_for_session_of_other_issuer_fails_session_issuer_mismatch() {
        let mut svm = setup();
        let a = fixture(&mut svm);
        let (b_authority, b_issuer) = new_issuer(&mut svm, "Other");
        // B signs as its own authority, with its own issuer, but A's session.
        let res = try_issue(&mut svm, &b_issuer, &a.session, &b_authority, &Pubkey::new_unique());
        assert_custom(res, 0, SESSION_ISSUER_MISMATCH);
    }

    #[test]
    fn t15_issue_before_window_fails_claim_window_closed() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        let a = SessionArgs::new(1);

        set_clock(&mut svm, a.claim_start - 1);
        let res = try_issue(&mut svm, &f.issuer, &f.session, &f.authority, &Pubkey::new_unique());
        assert_custom(res, 0, CLAIM_WINDOW_CLOSED);

        set_clock(&mut svm, a.claim_start); // the edge is inside
        assert_eq!(try_issue(&mut svm, &f.issuer, &f.session, &f.authority, &Pubkey::new_unique()), Ok(()));
    }

    #[test]
    fn t16_issue_after_window_by_authority_fails_claim_window_closed() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        let a = SessionArgs::new(1);

        set_clock(&mut svm, a.claim_end); // the edge is inside
        assert_eq!(try_issue(&mut svm, &f.issuer, &f.session, &f.authority, &Pubkey::new_unique()), Ok(()));

        set_clock(&mut svm, a.claim_end + 1);
        let res = try_issue(&mut svm, &f.issuer, &f.session, &f.authority, &Pubkey::new_unique());
        assert_custom(res, 0, CLAIM_WINDOW_CLOSED);
    }

    #[test]
    fn t17_issue_over_cap_fails_session_full() {
        let mut svm = setup();
        let mut a = SessionArgs::new(1);
        a.max_participants = 1;
        let f = fixture_with(&mut svm, a);

        assert_eq!(try_issue(&mut svm, &f.issuer, &f.session, &f.authority, &Pubkey::new_unique()), Ok(()));
        let res = try_issue(&mut svm, &f.issuer, &f.session, &f.authority, &Pubkey::new_unique());
        assert_custom(res, 0, SESSION_FULL);

        let s: Session = fetch(&svm, &f.session);
        assert_eq!(s.issued_count, 1);
    }

    // ---------- write_review ----------

    #[test]
    fn write_review_ok() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        let author = participant(&mut svm, &f);

        assert_eq!(try_review(&mut svm, &f.issuer, &f.session, &author, 4), Ok(()));

        let (pda, bump) = review_pda(&f.session, &author.pubkey());
        let r: Review = fetch(&svm, &pda);
        assert_eq!(r.author, author.pubkey());
        assert_eq!(r.session, f.session);
        assert_eq!(r.event, f.event); // == session.event
        assert_eq!(r.credential, credential_pda(&f.session, &author.pubkey(), CredentialKind::Participation).0);
        assert_eq!(r.content_hash, CONTENT_HASH);
        assert_eq!(r.rating, 4);
        assert_eq!(r.created_at, T0);
        assert_eq!(r.bump, bump);
    }

    #[test]
    fn t08_rating_0_and_6_fail_invalid_rating_1_and_5_ok() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        let author = participant(&mut svm, &f);
        assert_custom(try_review(&mut svm, &f.issuer, &f.session, &author, 0), 0, INVALID_RATING);
        assert_custom(try_review(&mut svm, &f.issuer, &f.session, &author, 6), 0, INVALID_RATING);

        assert_eq!(try_review(&mut svm, &f.issuer, &f.session, &author, 1), Ok(()));
        let other = participant(&mut svm, &f);
        assert_eq!(try_review(&mut svm, &f.issuer, &f.session, &other, 5), Ok(()));
    }

    #[test]
    fn t01_review_without_credential_fails_account_not_initialized() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        let author = funded(&mut svm); // no credential issued
        assert_custom(try_review(&mut svm, &f.issuer, &f.session, &author, 5), 0, ACCOUNT_NOT_INITIALIZED);
    }

    #[test]
    fn t02_review_with_credential_of_other_session_same_event_fails_constraint_seeds() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        let a2 = SessionArgs::new(2);
        assert_eq!(try_session(&mut svm, &f.authority, &f.issuer, &f.event, &a2), Ok(()));
        let session2 = session_pda(&f.event, 2).0;

        let author = funded(&mut svm);
        assert_eq!(try_issue(&mut svm, &f.issuer, &session2, &f.authority, &author.pubkey()), Ok(()));
        let cred2 = credential_pda(&session2, &author.pubkey(), CredentialKind::Participation).0;

        // Review session 1 using the credential of session 2.
        let ix = ix_write_review(&f.issuer, &f.session, &cred2, &author.pubkey(), 5);
        assert_custom(send(&mut svm, &[ix], &author, &[&author]), 0, CONSTRAINT_SEEDS);
    }

    #[test]
    fn t03_review_with_credential_of_other_person_fails_constraint_seeds() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        let holder = participant(&mut svm, &f);
        let thief = funded(&mut svm);
        let holders_cred = credential_pda(&f.session, &holder.pubkey(), CredentialKind::Participation).0;

        let ix = ix_write_review(&f.issuer, &f.session, &holders_cred, &thief.pubkey(), 5);
        assert_custom(send(&mut svm, &[ix], &thief, &[&thief]), 0, CONSTRAINT_SEEDS);
    }

    #[test]
    fn t06_authority_reviews_own_session_fails_self_review() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        // The authority issues a credential to itself: allowed, but it cannot review.
        assert_eq!(try_issue(&mut svm, &f.issuer, &f.session, &f.authority, &f.authority.pubkey()), Ok(()));
        assert_custom(try_review(&mut svm, &f.issuer, &f.session, &f.authority, 5), 0, SELF_REVIEW);
    }

    #[test]
    fn t06_claim_signer_reviews_session_fails_self_review() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        let claim_signer = funded(&mut svm);
        let ix = ix_set_claim_signer(&f.issuer, &f.authority.pubkey(), Some(claim_signer.pubkey()));
        assert_eq!(send(&mut svm, &[ix], &f.authority, &[&f.authority]), Ok(()));
        assert_eq!(try_issue(&mut svm, &f.issuer, &f.session, &claim_signer, &claim_signer.pubkey()), Ok(()));

        assert_custom(try_review(&mut svm, &f.issuer, &f.session, &claim_signer, 5), 0, SELF_REVIEW);
    }

    /// The binding that SelfReview depends on: the authority of A, holding a credential
    /// for A's session, passes issuer B (whose authority is someone else) to dodge
    /// SelfReview. session.issuer == issuer stops it.
    #[test]
    fn authority_passes_other_issuer_to_dodge_self_review_fails_session_issuer_mismatch() {
        let mut svm = setup();
        let a = fixture(&mut svm);
        let (_b_authority, b_issuer) = new_issuer(&mut svm, "Other");
        assert_eq!(try_issue(&mut svm, &a.issuer, &a.session, &a.authority, &a.authority.pubkey()), Ok(()));

        let res = try_review(&mut svm, &b_issuer, &a.session, &a.authority, 5);
        assert_custom(res, 0, SESSION_ISSUER_MISMATCH);
        assert!(svm.get_account(&review_pda(&a.session, &a.authority.pubkey()).0).is_none());
    }

    #[test]
    fn t07_second_review_same_session_fails_already_in_use() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        let author = participant(&mut svm, &f);
        assert_eq!(try_review(&mut svm, &f.issuer, &f.session, &author, 5), Ok(()));
        assert_custom(try_review(&mut svm, &f.issuer, &f.session, &author, 3), 0, ALREADY_IN_USE);
    }

    // ---------- close_review ----------

    #[test]
    fn close_review_returns_deposit_and_allows_new_review() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        let author = participant(&mut svm, &f);
        assert_eq!(try_review(&mut svm, &f.issuer, &f.session, &author, 2), Ok(()));

        let review = review_pda(&f.session, &author.pubkey()).0;
        let deposit = svm.get_account(&review).unwrap().lamports;
        let before = svm.get_balance(&author.pubkey()).unwrap();

        let ix = ix_close_review(&review, &author.pubkey());
        assert_eq!(send(&mut svm, &[ix], &author, &[&author]), Ok(()));

        assert!(svm.get_account(&review).map_or(true, |a| a.lamports == 0));
        let after = svm.get_balance(&author.pubkey()).unwrap();
        assert_eq!(after, before + deposit - 5_000); // minus one signature fee

        // A5: withdraw, then a new review for the same session.
        assert_eq!(try_review(&mut svm, &f.issuer, &f.session, &author, 5), Ok(()));
        let r: Review = fetch(&svm, &review);
        assert_eq!(r.rating, 5);
    }

    #[test]
    fn t14_close_review_of_other_author_fails_constraint_seeds() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        let author = participant(&mut svm, &f);
        assert_eq!(try_review(&mut svm, &f.issuer, &f.session, &author, 5), Ok(()));
        let review = review_pda(&f.session, &author.pubkey()).0;

        let other = funded(&mut svm);
        let ix = ix_close_review(&review, &other.pubkey());
        assert_custom(send(&mut svm, &[ix], &other, &[&other]), 0, CONSTRAINT_SEEDS);
        assert!(svm.get_account(&review).is_some());
    }

    // ---------- create_topic ----------

    #[test]
    fn create_topic_ok() {
        let mut svm = setup();
        let (authority, issuer) = new_issuer(&mut svm, "IslandDAO");

        let ix = ix_create_topic(&issuer, &authority.pubkey(), 7, "Solana development");
        assert_eq!(send(&mut svm, &[ix], &authority, &[&authority]), Ok(()));

        let (pda, bump) = topic_pda(&issuer, 7);
        assert_eq!(svm.get_account(&pda).unwrap().data.len(), 103);
        let t: Topic = fetch(&svm, &pda);
        assert_eq!(t.issuer, issuer);
        assert_eq!(t.topic_id, 7);
        assert_eq!(t.name, "Solana development");
        assert_eq!(t.bump, bump);
        // issuer @8
        let raw = svm.get_account(&pda).unwrap().data;
        assert_eq!(&raw[8..40], issuer.as_ref());
    }

    #[test]
    fn create_topic_name_50_bytes_ok_51_fails_name_too_long() {
        let mut svm = setup();
        let (authority, issuer) = new_issuer(&mut svm, "IslandDAO");

        let ok = ix_create_topic(&issuer, &authority.pubkey(), 1, &"α".repeat(25)); // 50 bytes
        assert_eq!(send(&mut svm, &[ok], &authority, &[&authority]), Ok(()));

        let long = format!("{}a", "α".repeat(25)); // 51 bytes
        let bad = ix_create_topic(&issuer, &authority.pubkey(), 2, &long);
        assert_custom(send(&mut svm, &[bad], &authority, &[&authority]), 0, NAME_TOO_LONG);
    }

    #[test]
    fn create_topic_by_non_authority_fails_has_one_on_issuer() {
        let mut svm = setup();
        let (_authority, issuer) = new_issuer(&mut svm, "IslandDAO");
        let attacker = funded(&mut svm);

        let ix = ix_create_topic(&issuer, &attacker.pubkey(), 1, "Fake");
        assert_has_one(send_logged(&mut svm, &[ix], &attacker, &[&attacker]), "issuer");
        assert!(svm.get_account(&topic_pda(&issuer, 1).0).is_none());
    }

    #[test]
    fn create_topic_same_id_twice_fails_already_in_use() {
        let mut svm = setup();
        let (authority, issuer) = new_issuer(&mut svm, "IslandDAO");

        new_topic(&mut svm, &authority, &issuer, 3);
        let again = ix_create_topic(&issuer, &authority.pubkey(), 3, "Again");
        assert_custom(send(&mut svm, &[again], &authority, &[&authority]), 0, ALREADY_IN_USE);
    }

    // ---------- issue_expertise ----------

    #[test]
    fn issue_expertise_ok() {
        let mut svm = setup();
        set_clock(&mut svm, T0);
        let (authority, issuer) = new_issuer(&mut svm, "IslandDAO");
        let topic = new_topic(&mut svm, &authority, &issuer, 1);
        let holder = Pubkey::new_unique();

        let ix = ix_issue_expertise(&issuer, &topic, &authority.pubkey(), &holder, 2);
        assert_eq!(send(&mut svm, &[ix], &authority, &[&authority]), Ok(()));

        let (pda, bump) = credential_pda(&topic, &holder, CredentialKind::Expertise);
        assert_eq!(svm.get_account(&pda).unwrap().data.len(), 124);
        let c: Credential = fetch(&svm, &pda);
        assert_eq!(c.issuer, issuer);
        assert_eq!(c.scope, topic);
        assert_eq!(c.holder, holder);
        assert_eq!(c.kind, CredentialKind::Expertise);
        assert_eq!(c.level, 2);
        assert_eq!(c.issued_at, T0);
        assert!(!c.revoked);
        assert_eq!(c.revoked_at, 0);
        assert_eq!(c.bump, bump);
        // memcmp: issuer @8, scope @40, holder @72
        let raw = svm.get_account(&pda).unwrap().data;
        assert_eq!(&raw[8..40], issuer.as_ref());
        assert_eq!(&raw[40..72], topic.as_ref());
        assert_eq!(&raw[72..104], holder.as_ref());
    }

    #[test]
    fn issue_expertise_level_0_and_4_fail_invalid_level_1_and_3_ok() {
        let mut svm = setup();
        let (authority, issuer) = new_issuer(&mut svm, "IslandDAO");
        let topic = new_topic(&mut svm, &authority, &issuer, 1);

        for level in [0u8, 4] {
            let ix = ix_issue_expertise(&issuer, &topic, &authority.pubkey(), &Pubkey::new_unique(), level);
            assert_custom(send(&mut svm, &[ix], &authority, &[&authority]), 0, INVALID_LEVEL);
        }
        for level in [1u8, 3] {
            let ix = ix_issue_expertise(&issuer, &topic, &authority.pubkey(), &Pubkey::new_unique(), level);
            assert_eq!(send(&mut svm, &[ix], &authority, &[&authority]), Ok(()));
        }
    }

    #[test]
    fn issue_expertise_twice_same_holder_fails_already_in_use() {
        let mut svm = setup();
        let (authority, issuer) = new_issuer(&mut svm, "IslandDAO");
        let topic = new_topic(&mut svm, &authority, &issuer, 1);
        let holder = Pubkey::new_unique();

        let a = ix_issue_expertise(&issuer, &topic, &authority.pubkey(), &holder, 1);
        assert_eq!(send(&mut svm, &[a], &authority, &[&authority]), Ok(()));
        let b = ix_issue_expertise(&issuer, &topic, &authority.pubkey(), &holder, 3);
        assert_custom(send(&mut svm, &[b], &authority, &[&authority]), 0, ALREADY_IN_USE);
    }

    #[test]
    fn issue_expertise_on_topic_of_other_issuer_fails_has_one_on_topic() {
        let mut svm = setup();
        let (a_authority, a_issuer) = new_issuer(&mut svm, "A");
        let a_topic = new_topic(&mut svm, &a_authority, &a_issuer, 1);
        let (b_authority, b_issuer) = new_issuer(&mut svm, "B");

        // B signs as its own authority, with its own issuer, but A's topic.
        let ix = ix_issue_expertise(&b_issuer, &a_topic, &b_authority.pubkey(), &Pubkey::new_unique(), 1);
        assert_has_one(send_logged(&mut svm, &[ix], &b_authority, &[&b_authority]), "topic");
    }

    #[test]
    fn t10a_claim_signer_issues_expertise_fails_has_one_on_issuer() {
        let mut svm = setup();
        let (authority, issuer) = new_issuer(&mut svm, "IslandDAO");
        let topic = new_topic(&mut svm, &authority, &issuer, 1);
        let claim_signer = funded(&mut svm);
        let set = ix_set_claim_signer(&issuer, &authority.pubkey(), Some(claim_signer.pubkey()));
        assert_eq!(send(&mut svm, &[set], &authority, &[&authority]), Ok(()));

        let holder = Pubkey::new_unique();
        let ix = ix_issue_expertise(&issuer, &topic, &claim_signer.pubkey(), &holder, 1);
        assert_has_one(send_logged(&mut svm, &[ix], &claim_signer, &[&claim_signer]), "issuer");
        assert!(svm.get_account(&credential_pda(&topic, &holder, CredentialKind::Expertise).0).is_none());
    }

    #[test]
    fn t04_review_with_expertise_instead_of_participation_fails_constraint_seeds() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        let topic = new_topic(&mut svm, &f.authority, &f.issuer, 1);
        let author = funded(&mut svm);
        let ix = ix_issue_expertise(&f.issuer, &topic, &f.authority.pubkey(), &author.pubkey(), 3);
        assert_eq!(send(&mut svm, &[ix], &f.authority, &[&f.authority]), Ok(()));

        // The author holds only Expertise and offers it in the Participation slot.
        let expertise = credential_pda(&topic, &author.pubkey(), CredentialKind::Expertise).0;
        let ix = ix_write_review(&f.issuer, &f.session, &expertise, &author.pubkey(), 5);
        assert_custom(send(&mut svm, &[ix], &author, &[&author]), 0, CONSTRAINT_SEEDS);
        assert!(svm.get_account(&review_pda(&f.session, &author.pubkey()).0).is_none());
    }

    // ---------- revoke_credential ----------

    fn participation_of(f: &Fixture, holder: &Keypair) -> Pubkey {
        credential_pda(&f.session, &holder.pubkey(), CredentialKind::Participation).0
    }

    fn try_revoke(svm: &mut LiteSVM, f: &Fixture, credential: &Pubkey) -> Result<(), TransactionError> {
        let ix = ix_revoke_credential(&f.issuer, credential, &f.authority.pubkey());
        send(svm, &[ix], &f.authority, &[&f.authority])
    }

    #[test]
    fn revoke_credential_ok_issued_count_unchanged() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        let p = participant(&mut svm, &f);
        let cred = participation_of(&f, &p);
        let before: Credential = fetch(&svm, &cred);
        let count_before = fetch::<Session>(&svm, &f.session).issued_count;

        set_clock(&mut svm, T0 + 600);
        assert_eq!(try_revoke(&mut svm, &f, &cred), Ok(()));

        let after: Credential = fetch(&svm, &cred);
        assert!(after.revoked);
        assert_eq!(after.revoked_at, T0 + 600);
        // Everything else untouched; the account stays visible.
        assert_eq!(after.issuer, before.issuer);
        assert_eq!(after.scope, before.scope);
        assert_eq!(after.holder, before.holder);
        assert_eq!(after.kind, before.kind);
        assert_eq!(after.issued_at, before.issued_at);
        assert_eq!(after.bump, before.bump);
        assert_eq!(fetch::<Session>(&svm, &f.session).issued_count, count_before);
    }

    #[test]
    fn revoke_expertise_credential_ok() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        let topic = new_topic(&mut svm, &f.authority, &f.issuer, 1);
        let holder = Pubkey::new_unique();
        let ix = ix_issue_expertise(&f.issuer, &topic, &f.authority.pubkey(), &holder, 2);
        assert_eq!(send(&mut svm, &[ix], &f.authority, &[&f.authority]), Ok(()));

        let cred = credential_pda(&topic, &holder, CredentialKind::Expertise).0;
        assert_eq!(try_revoke(&mut svm, &f, &cred), Ok(()));
        assert!(fetch::<Credential>(&svm, &cred).revoked);
    }

    #[test]
    fn t05_review_with_revoked_credential_fails_credential_revoked() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        let p = participant(&mut svm, &f);
        assert_eq!(try_revoke(&mut svm, &f, &participation_of(&f, &p)), Ok(()));

        assert_custom(try_review(&mut svm, &f.issuer, &f.session, &p, 5), 0, CREDENTIAL_REVOKED);
        assert!(svm.get_account(&review_pda(&f.session, &p.pubkey()).0).is_none());
    }

    #[test]
    fn t10b_claim_signer_revokes_fails_has_one_on_issuer() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        let claim_signer = funded(&mut svm);
        let set = ix_set_claim_signer(&f.issuer, &f.authority.pubkey(), Some(claim_signer.pubkey()));
        assert_eq!(send(&mut svm, &[set], &f.authority, &[&f.authority]), Ok(()));
        let p = participant(&mut svm, &f);
        let cred = participation_of(&f, &p);

        let ix = ix_revoke_credential(&f.issuer, &cred, &claim_signer.pubkey());
        assert_has_one(send_logged(&mut svm, &[ix], &claim_signer, &[&claim_signer]), "issuer");
        assert!(!fetch::<Credential>(&svm, &cred).revoked);
    }

    #[test]
    fn revoke_credential_of_other_issuer_fails_has_one_on_credential() {
        let mut svm = setup();
        let a = fixture(&mut svm);
        let p = participant(&mut svm, &a);
        let cred = participation_of(&a, &p);
        let (b_authority, b_issuer) = new_issuer(&mut svm, "Other");

        // B signs as its own authority, with its own issuer, but A's credential.
        let ix = ix_revoke_credential(&b_issuer, &cred, &b_authority.pubkey());
        assert_has_one(send_logged(&mut svm, &[ix], &b_authority, &[&b_authority]), "credential");
        assert!(!fetch::<Credential>(&svm, &cred).revoked);
    }

    #[test]
    fn revoke_twice_fails_credential_revoked_and_revoked_at_unchanged() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        let p = participant(&mut svm, &f);
        let cred = participation_of(&f, &p);

        set_clock(&mut svm, T0 + 600);
        assert_eq!(try_revoke(&mut svm, &f, &cred), Ok(()));

        set_clock(&mut svm, T0 + 3_600);
        assert_custom(try_revoke(&mut svm, &f, &cred), 0, CREDENTIAL_REVOKED);
        assert_eq!(fetch::<Credential>(&svm, &cred).revoked_at, T0 + 600);
    }

    #[test]
    fn review_written_before_revoke_stays_on_chain() {
        let mut svm = setup();
        let f = fixture(&mut svm);
        let p = participant(&mut svm, &f);
        assert_eq!(try_review(&mut svm, &f.issuer, &f.session, &p, 1), Ok(()));
        let review = review_pda(&f.session, &p.pubkey()).0;

        set_clock(&mut svm, T0 + 600);
        let cred = participation_of(&f, &p);
        assert_eq!(try_revoke(&mut svm, &f, &cred), Ok(()));

        // The review survives, and the order is provable on-chain:
        // revoked_at > created_at means "revoked after the review".
        let r: Review = fetch(&svm, &review);
        let c: Credential = fetch(&svm, &cred);
        assert_eq!(r.credential, cred);
        assert!(c.revoked_at > r.created_at);
    }
}
