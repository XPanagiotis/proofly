use anchor_lang::prelude::*;

// PDA seeds (docs/spec.md, On-chain program → Accounts).
// u64 ids go into seeds as little-endian bytes; CredentialKind as its Borsh index (1 byte).

/// Issuer: ["issuer", creator]
#[constant]
pub const ISSUER_SEED: &[u8] = b"issuer";

/// Event: ["event", issuer, event_id]
#[constant]
pub const EVENT_SEED: &[u8] = b"event";

/// Session: ["session", event, session_id]
#[constant]
pub const SESSION_SEED: &[u8] = b"session";

/// Topic: ["topic", issuer, topic_id]
#[constant]
pub const TOPIC_SEED: &[u8] = b"topic";

/// Credential: ["credential", scope, holder, kind]
#[constant]
pub const CREDENTIAL_SEED: &[u8] = b"credential";

/// Review: ["review", session, author]
#[constant]
pub const REVIEW_SEED: &[u8] = b"review";

// Limits, in bytes for strings (UTF-8 bytes, not characters).
pub const MAX_ISSUER_NAME: usize = 50;
pub const MAX_EVENT_NAME: usize = 64;
pub const MAX_PLACE: usize = 48;
pub const MAX_TOPIC_NAME: usize = 50;

/// A claim window may last at most 7 days.
pub const MAX_CLAIM_WINDOW_SECS: i64 = 7 * 86_400;

/// 1 ≤ max_participants ≤ 1.000
pub const MAX_PARTICIPANTS: u32 = 1_000;

/// A non-recurring event accepts only this session id.
pub const SINGLE_SESSION_ID: u64 = 1;
