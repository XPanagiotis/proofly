pub mod constants;
pub mod error;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

#[cfg(test)]
mod tests;

declare_id!("H9EN3buevcZxGkbfTBwUxtM4u7JGRB1vassBSRA9MBNf");

#[program]
pub mod reviews {
    use super::*;

    pub fn init_issuer(ctx: Context<InitIssuer>, name: String) -> Result<()> {
        handle_init_issuer(ctx, name)
    }

    pub fn set_claim_signer(ctx: Context<SetClaimSigner>, claim_signer: Option<Pubkey>) -> Result<()> {
        handle_set_claim_signer(ctx, claim_signer)
    }

    pub fn create_event(
        ctx: Context<CreateEvent>,
        event_id: u64,
        kind: EventKind,
        name: String,
        metadata_hash: [u8; 32],
        recurring: bool,
    ) -> Result<()> {
        handle_create_event(ctx, event_id, kind, name, metadata_hash, recurring)
    }

    #[allow(clippy::too_many_arguments)]
    pub fn create_session(
        ctx: Context<CreateSession>,
        session_id: u64,
        starts_at: i64,
        place: String,
        metadata_hash: [u8; 32],
        claim_start: i64,
        claim_end: i64,
        max_participants: u32,
    ) -> Result<()> {
        handle_create_session(
            ctx,
            session_id,
            starts_at,
            place,
            metadata_hash,
            claim_start,
            claim_end,
            max_participants,
        )
    }

    pub fn issue_credential(ctx: Context<IssueCredential>) -> Result<()> {
        handle_issue_credential(ctx)
    }

    pub fn write_review(ctx: Context<WriteReview>, content_hash: [u8; 32], rating: u8) -> Result<()> {
        handle_write_review(ctx, content_hash, rating)
    }

    pub fn close_review(ctx: Context<CloseReview>) -> Result<()> {
        handle_close_review(ctx)
    }

    pub fn create_topic(ctx: Context<CreateTopic>, topic_id: u64, name: String) -> Result<()> {
        handle_create_topic(ctx, topic_id, name)
    }

    pub fn issue_expertise(ctx: Context<IssueExpertise>, level: u8) -> Result<()> {
        handle_issue_expertise(ctx, level)
    }

    pub fn revoke_credential(ctx: Context<RevokeCredential>) -> Result<()> {
        handle_revoke_credential(ctx)
    }
}
