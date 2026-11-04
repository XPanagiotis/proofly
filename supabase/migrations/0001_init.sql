-- Proofly 0001: off-chain content, claims and auth nonces (docs/spec.md, "Δεδομένα (Supabase)").
-- Run once in Supabase → SQL Editor. Re-running is a no-op (tables and indexes use IF NOT EXISTS,
-- the bucket uses ON CONFLICT).
--
-- Addresses (accounts, wallets) are base58 text. Hashes and salts are lowercase hex.
-- RLS is on everywhere with no policies: only the server, with the secret key, reads and writes.
-- No rule of the program is enforced here; these constraints only keep the data well-formed.

-- Event and session descriptions. metadata_hash is fixed on-chain (no update_metadata), and the server
-- stores a description only if it matches.
create table if not exists meta (
  account        text primary key,
  kind           text not null check (kind in ('event', 'session')),
  description    text not null,
  status         text not null default 'active' check (status in ('active', 'removed')),
  removed_reason text
);

-- Photos of events, sessions and reviews. content_hash = the on-chain hash the photo belongs to
-- (metadata_hash for event/session, content_hash for a review). A photo is shown only while that equals
-- the owner's current on-chain hash, so a new review's photos sit next to the old ones without a clash.
create table if not exists photos (
  id             uuid primary key default gen_random_uuid(),
  owner          text not null,
  content_hash   text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  storage_key    text not null unique,
  sha256         text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  position       smallint not null check (position between 0 and 2),
  status         text not null default 'active' check (status in ('active', 'removed')),
  removed_reason text,
  unique (owner, content_hash, position)
);

-- Review text. The PDA ["review", session, author] is reused after close_review + a new review (A5),
-- so the row is replaced when text + salt match the current on-chain content_hash. Text is shown only
-- while content_hash equals the on-chain one. Moderation clears text and salt (flow ΣΤ).
create table if not exists reviews (
  review         text primary key,
  session        text not null,
  event          text not null,
  author         text not null,
  content_hash   text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  text           text,
  salt           text check (salt ~ '^[0-9a-f]{32}$'),
  status         text not null default 'active' check (status in ('active', 'removed')),
  removed_reason text,
  created_at     timestamptz not null default now()
);
create index if not exists reviews_session_idx on reviews (session);
create index if not exists reviews_event_idx on reviews (event);

-- One row per QR claim attempt; tx_signature is empty until a transaction lands.
-- Rate limits and "top-up once per wallet" are read from here.
create table if not exists claims (
  id             bigint generated always as identity primary key,
  session        text not null,
  wallet         text not null,
  ip             text not null,
  tx_signature   text,
  topped_up      boolean not null default false,
  created_at     timestamptz not null default now()
);
create index if not exists claims_session_idx on claims (session);
create index if not exists claims_wallet_time_idx on claims (wallet, created_at);
create index if not exists claims_ip_time_idx on claims (ip, created_at);
create index if not exists claims_topped_up_idx on claims (wallet) where topped_up;

-- SIWS nonces, shared by every Vercel instance. Consumed with one statement:
--   update auth_nonces set used_at = now()
--   where nonce = $1 and used_at is null and expires_at > now() returning nonce;
create table if not exists auth_nonces (
  nonce          text primary key,
  expires_at     timestamptz not null,
  used_at        timestamptz
);
create index if not exists auth_nonces_expires_idx on auth_nonces (expires_at);

alter table meta        enable row level security;
alter table photos      enable row level security;
alter table reviews     enable row level security;
alter table claims      enable row level security;
alter table auth_nonces enable row level security;

-- Photos bucket: public read, 2 MB, JPEG or WebP. Only the server uploads (secret key).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 2097152, array['image/jpeg', 'image/webp'])
on conflict (id) do nothing;
