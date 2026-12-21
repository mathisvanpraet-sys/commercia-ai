-- Preview hardening: org members must not read invitation token hashes via PostgREST.
-- Target: livffvwtlwlyrfqetbwz (commercia-ai-preview) only.
-- NEVER apply on Production (syptbvgoahwbhxqotmdr) without an explicit human order.
-- DO NOT APPLY without explicit human GO.
-- Requires Wave C: public.organization_invitations and public.is_org_member.
-- Compatible with Wave A quotas and Wave B API guards: neither is modified.
-- The Next.js API already omits token_hash and uses the service role for invite writes.
-- This file does not delete invitation rows or drop the table.
-- Rollback (Preview only, manual): supabase/rollback-harden-org-invitations-select-v1.sql
-- Verify (readonly): supabase/verify-harden-creations-invitations-readonly.sql

begin;

alter table public.organization_invitations enable row level security;
alter table public.organization_invitations force row level security;

revoke all on table public.organization_invitations from public, anon, authenticated;

grant select (
  id,
  organization_id,
  email,
  role,
  expires_at,
  invited_by,
  created_at,
  accepted_at,
  revoked_at
) on table public.organization_invitations to authenticated;

grant select, insert, update, delete on table public.organization_invitations to service_role;

drop policy if exists organization_invitations_select on public.organization_invitations;
create policy organization_invitations_select on public.organization_invitations
  for select to authenticated
  using (public.is_org_member(organization_id));

commit;
