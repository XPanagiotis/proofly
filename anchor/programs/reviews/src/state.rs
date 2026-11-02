use anchor_lang::prelude::*;

use crate::constants::*;

// Field order defines the memcmp offsets in docs/spec.md. Do not reorder.
// Enum order is locked: the Borsh index is the stored byte (and the seed byte for CredentialKind).

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum EventKind {
    Workshop,   // 0
    Talk,       // 1
    Meetup,     // 2
    Course,     // 3
    Conference, // 4
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum CredentialKind {
    Participation, // 0
    Expertise,     // 1
}

impl CredentialKind {
    /// The single seed byte; equal to the Borsh index.
    pub fn seed(&self) -> [u8; 1] {
        [*self as u8]
    }
}

/// 160 bytes. Seeds: ["issuer", creator]
#[account]
#[derive(InitSpace)]
pub struct Issuer {
    pub creator: Pubkey,              // @8
    pub authority: Pubkey,            // @40
    pub claim_signer: Option<Pubkey>, // @72
    #[max_len(MAX_ISSUER_NAME)]
    pub name: String,
    pub bump: u8,
}

/// 151 bytes. Seeds: ["event", issuer, event_id]
#[account]
#[derive(InitSpace)]
pub struct Event {
    pub issuer: Pubkey, // @8
    pub event_id: u64,
    pub kind: EventKind,
    pub recurring: bool,
    #[max_len(MAX_EVENT_NAME)]
    pub name: String,
    pub metadata_hash: [u8; 32],
    pub bump: u8,
}

/// 197 bytes. Seeds: ["session", event, session_id]
#[account]
#[derive(InitSpace)]
pub struct Session {
    pub event: Pubkey,  // @8
    pub issuer: Pubkey, // @40
    pub session_id: u64,
    pub starts_at: i64,
    #[max_len(MAX_PLACE)]
    pub place: String,
    pub metadata_hash: [u8; 32],
    pub claim_start: i64,
    pub claim_end: i64,
    pub max_participants: u32,
    pub issued_count: u32,
    pub bump: u8,
}

/// 103 bytes. Seeds: ["topic", issuer, topic_id]
#[account]
#[derive(InitSpace)]
pub struct Topic {
    pub issuer: Pubkey, // @8
    pub topic_id: u64,
    #[max_len(MAX_TOPIC_NAME)]
    pub name: String,
    pub bump: u8,
}

/// 124 bytes. Seeds: ["credential", scope, holder, kind]
/// scope = session (Participation) or topic (Expertise).
#[account]
#[derive(InitSpace)]
pub struct Credential {
    pub issuer: Pubkey, // @8
    pub scope: Pubkey,  // @40
    pub holder: Pubkey, // @72
    pub kind: CredentialKind,
    pub level: u8,
    pub issued_at: i64,
    pub revoked: bool,
    pub revoked_at: i64, // 0 while not revoked
    pub bump: u8,
}

/// 178 bytes. Seeds: ["review", session, author]
#[account]
#[derive(InitSpace)]
pub struct Review {
    pub author: Pubkey,     // @8
    pub session: Pubkey,    // @40
    pub event: Pubkey,      // @72
    pub credential: Pubkey, // @104
    pub content_hash: [u8; 32],
    pub rating: u8,
    pub created_at: i64,
    pub bump: u8,
}
