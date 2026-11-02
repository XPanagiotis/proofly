use anchor_lang::prelude::*;

use crate::constants::*;
use crate::error::ReviewsError;
use crate::state::{Credential, Issuer};

#[derive(Accounts)]
pub struct RevokeCredential<'info> {
    // Authority only. The claim signer fails here with ConstraintHasOne on `issuer`.
    #[account(
        seeds = [ISSUER_SEED, issuer.creator.as_ref()],
        bump = issuer.bump,
        has_one = authority,
    )]
    pub issuer: Account<'info, Issuer>,
    // credential.issuer == issuer: ConstraintHasOne on `credential` otherwise.
    // Not already revoked: revoked_at is public history (the issuer page shows
    // revocations that came after a review), so it is written exactly once.
    #[account(
        mut,
        has_one = issuer,
        constraint = !credential.revoked @ ReviewsError::CredentialRevoked,
    )]
    pub credential: Account<'info, Credential>,
    pub authority: Signer<'info>,
}

/// Marks the credential revoked; the account stays, so the revocation stays visible.
/// session.issued_count is not decremented: the seat was used.
pub fn handle_revoke_credential(ctx: Context<RevokeCredential>) -> Result<()> {
    let credential = &mut ctx.accounts.credential;
    credential.revoked = true;
    credential.revoked_at = Clock::get()?.unix_timestamp;
    Ok(())
}
