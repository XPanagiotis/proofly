use anchor_lang::prelude::*;

use crate::constants::*;
use crate::error::ReviewsError;
use crate::state::{Credential, CredentialKind, Issuer, Topic};

#[derive(Accounts)]
pub struct IssueExpertise<'info> {
    // Authority only. The claim signer fails here with ConstraintHasOne on `issuer`.
    #[account(
        seeds = [ISSUER_SEED, issuer.creator.as_ref()],
        bump = issuer.bump,
        has_one = authority,
    )]
    pub issuer: Account<'info, Issuer>,
    // topic.issuer == issuer. A topic of another issuer fails with ConstraintHasOne on `topic`.
    #[account(has_one = issuer)]
    pub topic: Account<'info, Topic>,
    #[account(mut)]
    pub authority: Signer<'info>,
    /// CHECK: only the address is used, as a seed and as `credential.holder`.
    pub holder: UncheckedAccount<'info>,
    // PDA ["credential", topic, holder, Expertise]: one per (topic, holder).
    // A second issue fails in the System Program with "already in use".
    // The Expertise seed byte keeps it out of the Participation slot that write_review reads.
    #[account(
        init,
        payer = authority,
        space = 8 + Credential::INIT_SPACE,
        seeds = [
            CREDENTIAL_SEED,
            topic.key().as_ref(),
            holder.key().as_ref(),
            &CredentialKind::Expertise.seed(),
        ],
        bump,
    )]
    pub credential: Account<'info, Credential>,
    pub system_program: Program<'info, System>,
}

pub fn handle_issue_expertise(ctx: Context<IssueExpertise>, level: u8) -> Result<()> {
    require!((1..=3).contains(&level), ReviewsError::InvalidLevel);

    let credential = &mut ctx.accounts.credential;
    credential.issuer = ctx.accounts.issuer.key();
    credential.scope = ctx.accounts.topic.key();
    credential.holder = ctx.accounts.holder.key();
    credential.kind = CredentialKind::Expertise;
    credential.level = level;
    credential.issued_at = Clock::get()?.unix_timestamp;
    credential.revoked = false;
    credential.revoked_at = 0;
    credential.bump = ctx.bumps.credential;
    Ok(())
}
