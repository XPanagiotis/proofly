use anchor_lang::prelude::*;

use crate::constants::*;
use crate::error::ReviewsError;
use crate::state::{Event, Issuer, Session};

#[derive(Accounts)]
#[instruction(session_id: u64)]
pub struct CreateSession<'info> {
    #[account(
        seeds = [ISSUER_SEED, issuer.creator.as_ref()],
        bump = issuer.bump,
        has_one = authority,
    )]
    pub issuer: Account<'info, Issuer>,
    // No seeds here on purpose: an event of another issuer must fail with
    // EventIssuerMismatch, not ConstraintSeeds. Account<Event> already proves it
    // is a genuine Event owned by this program.
    #[account(has_one = issuer @ ReviewsError::EventIssuerMismatch)]
    pub event: Account<'info, Event>,
    // PDA ["session", event, session_id]: one session per (event, session_id).
    #[account(
        init,
        payer = authority,
        space = 8 + Session::INIT_SPACE,
        seeds = [SESSION_SEED, event.key().as_ref(), &session_id.to_le_bytes()],
        bump,
    )]
    pub session: Account<'info, Session>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[allow(clippy::too_many_arguments)]
pub fn handle_create_session(
    ctx: Context<CreateSession>,
    session_id: u64,
    starts_at: i64,
    place: String,
    metadata_hash: [u8; 32],
    claim_start: i64,
    claim_end: i64,
    max_participants: u32,
) -> Result<()> {
    require!(
        ctx.accounts.event.recurring || session_id == SINGLE_SESSION_ID,
        ReviewsError::NotRecurring
    );

    // claim_start < claim_end <= claim_start + 7 days, without overflow.
    let duration = claim_end
        .checked_sub(claim_start)
        .ok_or(ReviewsError::InvalidWindow)?;
    require!(
        duration > 0 && duration <= MAX_CLAIM_WINDOW_SECS,
        ReviewsError::InvalidWindow
    );

    require!(
        (1..=MAX_PARTICIPANTS).contains(&max_participants),
        ReviewsError::InvalidCap
    );
    require!(place.len() <= MAX_PLACE, ReviewsError::NameTooLong);

    let session = &mut ctx.accounts.session;
    session.event = ctx.accounts.event.key();
    session.issuer = ctx.accounts.issuer.key();
    session.session_id = session_id;
    session.starts_at = starts_at;
    session.place = place;
    session.metadata_hash = metadata_hash;
    session.claim_start = claim_start;
    session.claim_end = claim_end;
    session.max_participants = max_participants;
    session.issued_count = 0;
    session.bump = ctx.bumps.session;
    Ok(())
}
