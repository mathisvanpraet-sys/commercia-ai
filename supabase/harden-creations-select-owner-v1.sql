-- Preview hardening: creations SELECT is owner-only.
-- Target: livffvwtlwlyrfqetbwz (commercia-ai-preview) only.
-- NEVER apply on Production (syptbvgoahwbhxqotmdr) without an explicit human order.
-- DO NOT APPLY without explicit human GO.
-- Wave C add-organizations-v1.sql currently lets org members read colleagues' creations
-- via PostgREST even though the Next.js API already scopes user_id.
-- Compatible with Wave A quotas and Wave B API guards: neither is modified.
-- Re-apply this file after any Wave C re-apply, because add-organizations-v1.sql
-- recreates the org-member creations_select policy.
-- This file does not delete rows, drop tables, or grant INSERT to authenticated.
-- Rollback (Preview only, manual): supabase/rollback-harden-creations-select-owner-v1.sql
-- Verify (readonly): supabase/verify-harden-creations-invitations-readonly.sql

begin;

alter table public.creations enable row level security;
alter table public.creations force row level security;

revoke all on table public.creations from public, anon;
grant select, delete on table public.creations to authenticated;

drop policy if exists creations_select on public.creations;
create policy creations_select on public.creations
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists creations_delete on public.creations;
create policy creations_delete on public.creations
  for delete to authenticated
  using (user_id = (select auth.uid()));

commit;
