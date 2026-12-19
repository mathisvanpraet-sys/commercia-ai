-- Commercia AI — owner suspension write helper.
-- Preview only: livffvwtlwlyrfqetbwz.supabase.co
-- NEVER apply on Production (syptbvgoahwbhxqotmdr).
-- DO NOT APPLY without explicit human GO.
-- Apply AFTER supabase/add-org-suspension-v1.sql.
-- Does NOT delete client data. Does NOT weaken RLS. Does NOT drop any function.
-- Authenticated users cannot execute this function. Writes stay service_role only.
-- The application owner API verifies membership, then calls this function with the service role.
-- Function owner remains the role that applies this script (typically postgres / supabase_admin).

begin;

do $$
begin
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'organizations'
      and column_name = 'suspended_at'
  ) then
    raise exception 'apply add-org-suspension-v1.sql first';
  end if;
end $$;

create or replace function public.org_set_suspended(
  p_organization_id uuid,
  p_suspended boolean
)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  next_value timestamptz;
begin
  if p_organization_id is null or p_suspended is null then
    raise exception 'organization suspension invalid';
  end if;

  if not exists (
    select 1 from public.organizations o where o.id = p_organization_id
  ) then
    raise exception 'organization inaccessible';
  end if;

  next_value := case when p_suspended then now() else null end;

  update public.organizations
  set suspended_at = next_value
  where id = p_organization_id;

  return next_value;
end;
$$;

revoke all on function public.org_set_suspended(uuid, boolean) from public, anon, authenticated;
grant execute on function public.org_set_suspended(uuid, boolean) to service_role;

commit;
