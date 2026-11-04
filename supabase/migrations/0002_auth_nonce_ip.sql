-- Proofly 0002: per-IP limit for GET /api/auth (docs/spec.md, "Δεδομένα (Supabase)").
-- GET /api/auth first runs `delete from auth_nonces where expires_at <= now()`, then counts the
-- unexpired nonces of the caller's IP (limit 20), then inserts the new nonce with its IP.
-- Rows from before this migration keep ip = null: they expire within 5 minutes and are deleted.
alter table auth_nonces add column if not exists ip text;
create index if not exists auth_nonces_ip_expires_idx on auth_nonces (ip, expires_at);
