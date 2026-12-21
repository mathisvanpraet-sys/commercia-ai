-- Preview rollback: restore Wave C creations_select (own rows OR org membership).
-- Target: livffvwtlwlyrfqetbwz only. NEVER apply on Production without an explicit human order.
-- DO NOT APPLY without explicit human GO.
-- Does not delete creations rows.

begin;

drop policy if exists creations_select on public.creations;
create policy creations_select on public.creations
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (
      organization_id is not null
      and public.is_org_member(organization_id)
    )
  );

commit;
