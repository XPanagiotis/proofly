use anchor_lang::prelude::*;

use crate::constants::*;
use crate::error::ReviewsError;
use crate::state::{Credential, CredentialKind, Issuer, Session};

#[derive(Accounts)]
pub struct IssueCredential<'info> {
    #[account(
        seeds = [ISSUER_SEED, issuer.creator.as_ref()],
        bump = issuer.bump,
    )]
    pub issuer: Account<'info, Issuer>,
    // No seeds here on purpose: a session of another issuer must fail with
    // SessionIssuerMismatch, not ConstraintSeeds. Account<Session> already proves
    // it is a genuine Session owned by this program.
    #[account(mut, has_one = issuer @ ReviewsError::SessionIssuerMismatch)]
    pub session: Account<'info, Session>,
    // The authority or the claim signer. The claim signer can reach only this
    // instruction, so it can only ever issue Participation.
    #[account(
        mut,
        constraint = signer.key() == issuer.authority
            || Some(signer.key()) == issuer.claim_signer
            @ ReviewsError::UnauthorizedIssuer,
    )]
    pub signer: Signer<'info>,
    /// CHECK: only the address is used, as a seed and as `credential.holder`.
    pub holder: UncheckedAccount<'info>,
    // PDA ["credential", session, holder, Participation]: one per (session, holder).
    // A second issue fails in the System Program with "already in use".
    #[account(
        init,
        payer = signer,
        space = 8 + Credential::INIT_SPACE,
        seeds = [
            CREDENTIAL_SEED,
            session.key().as_ref(),
            holder.key().as_ref(),
            &CredentialKind::Participation.seed(),
        ],
        bump,
    )]
    pub credential: Account<'info, Credential>,
    pub system_program: Program<'info, System>,
}

pub fn handle_issue_credential(ctx: Context<IssueCredential>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let session = &mut ctx.accounts.session;

    // The window applies to everyone, the authority included.
    require!(
        session.claim_start <= now && now <= session.claim_end,
        ReviewsError::ClaimWindowClosed
    );
    require!(
        session.issued_count < session.max_participants,
        ReviewsError::SessionFull
    );
    session.issued_count = session
        .issued_count
        .checked_add(1)
        .ok_or(ReviewsError::SessionFull)?;

    let credential = &mut ctx.accounts.credential;
    credential.issuer = ctx.accounts.issuer.key();
    credential.scope = session.key();
    credential.holder = ctx.accounts.holder.key();
    credential.kind = CredentialKind::Participation;
    credential.level = 0; // Participation has no level
    credential.issued_at = now;
    credential.revoked = false;
    credential.revoked_at = 0;
    credential.bump = ctx.bumps.credential;
    Ok(())
}
