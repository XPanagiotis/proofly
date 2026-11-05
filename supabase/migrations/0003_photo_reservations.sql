-- Proofly 0003: photo reservations (Phase 3β, docs/spec.md "Off-chain server").
-- Run once in Supabase → SQL Editor. Re-running is a no-op.
--
-- POST /api/meta/:account and POST /api/reviews take the text plus the list of photo sha256s and
-- check the whole on-chain hash. If it matches, they write one row per photo with status 'pending'
-- and no file: a reservation for exactly those bytes. PUT /api/photos/:owner/:position accepts only
-- bytes whose sha256 equals the reservation, uploads them to Storage and sets status 'active'.

-- 1. status: 'pending' (reserved, no file yet) next to 'active' and 'removed'.
alter table photos drop constraint if exists photos_status_check;
alter table photos add constraint photos_status_check
  check (status in ('pending', 'active', 'removed'));

-- 2. storage_key is empty while the row is pending. The existing unique constraint on storage_key
--    allows any number of nulls.
alter table photos alter column storage_key drop not null;

-- 3. An active photo always has a file.
alter table photos drop constraint if exists photos_active_has_file;
alter table photos add constraint photos_active_has_file
  check (status <> 'active' or storage_key is not null);
