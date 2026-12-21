-- Preview rollback: restore table-level SELECT on organization_invitations, including token_hash.
-- Target: livffvwtlwlyrfqetbwz only. NEVER apply on Production without an explicit human order.
-- DO NOT APPLY without explicit human GO.
-- Does not delete invitation rows.

begin;

revoke all on table public.organization_invitations from public, anon, authenticated;
grant select on table public.organization_invitations to authenticated;
grant select, insert, update, delete on table public.organization_invitations to service_role;

drop policy if exists organization_invitations_select on public.organization_invitations;
create policy organization_invitations_select on public.organization_invitations
  for select to authenticated
  using (public.is_org_member(organization_id));

commit;
