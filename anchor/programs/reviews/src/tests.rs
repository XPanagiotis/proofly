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

    const DISC: usize = 8;
    const LAMPORTS_PER_SOL: u64 = 1_000_000_000;

    // Error codes. Custom program errors are 6000 + index (error.rs).
    const NAME_TOO_LONG: u32 = 6000;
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

    fn fetch<T: AccountDeserialize>(svm: &LiteSVM, address: &Pubkey) -> T {
        let account = svm.get_account(address).expect("account missing");
        T::try_deserialize(&mut account.data.as_slice()).unwrap()
    }

    // ---------- PDAs ----------

    fn issuer_pda(creator: &Pubkey) -> (Pubkey, u8) {
        Pubkey::find_program_address(&[ISSUER_SEED, creator.as_ref()], &PROGRAM_ID)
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

    /// Creates an issuer for a fresh funded creator. Returns (creator, issuer PDA).
    fn new_issuer(svm: &mut LiteSVM, name: &str) -> (Keypair, Pubkey) {
        let creator = funded(svm);
        let res = send(svm, &[ix_init_issuer(&creator.pubkey(), name)], &creator, &[&creator]);
        assert_eq!(res, Ok(()));
        let pda = issuer_pda(&creator.pubkey()).0;
        (creator, pda)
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
}
