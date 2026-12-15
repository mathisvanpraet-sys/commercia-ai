-- Preview ONLY — readonly grant check for org bootstrap
-- Target: livffvwtlwlyrfqetbwz.supabase.co

select
  to_regclass('public.organizations') is not null as organizations_exists,
  has_table_privilege('service_role', 'public.organizations', 'SELECT') as org_select,
  has_table_privilege('service_role', 'public.organizations', 'INSERT') as org_insert,
  has_table_privilege('service_role', 'public.organization_members', 'INSERT') as member_insert,
  has_table_privilege('service_role', 'public.establishments', 'INSERT') as est_insert,
  has_table_privilege('authenticated', 'public.organizations', 'SELECT') as auth_org_select,
  not has_table_privilege('anon', 'public.organizations', 'INSERT') as anon_cannot_insert;
