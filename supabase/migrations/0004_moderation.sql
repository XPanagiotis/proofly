-- Proofly 0004: moderation (Phase 3γ, docs/spec.md flow ΣΤ and DELETE /api/admin/content/:id).
-- Run once in Supabase → SQL Editor. Re-running is a no-op.
--
-- Removing a description deletes its text: description becomes null, status 'removed', with
-- removed_reason. Review rows already allow text and salt to be null (0001).

alter table meta alter column description drop not null;

-- An active description always has its text.
alter table meta drop constraint if exists meta_active_has_text;
alter table meta add constraint meta_active_has_text
  check (status <> 'active' or description is not null);
