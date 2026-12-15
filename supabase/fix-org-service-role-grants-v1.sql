-- =============================================================================
-- FIX — Grant service_role on org tables (Preview ONLY)
-- Target: livffvwtlwlyrfqetbwz.supabase.co — NEVER Production
-- =============================================================================
-- Root cause: add-organizations-v1.sql revoked ALL from public/anon/authenticated
-- and granted SELECT to authenticated only. On projects where service_role no longer
-- inherits default table grants, Next.js admin inserts fail with Postgres 42501
-- ("permission denied for table organizations") → UI "Impossible de créer l'organisation".
--
-- Non-destructive: GRANT only. Does not disable RLS. No DROP / DELETE / TRUNCATE.
-- Safe to re-run.
-- =============================================================================

grant select, insert, update, delete on table public.organizations to service_role;
grant select, insert, update, delete on table public.organization_members to service_role;
grant select, insert, update, delete on table public.organization_invitations to service_role;
grant select, insert, update, delete on table public.establishments to service_role;
grant select, insert, update, delete on table public.org_campaigns to service_role;
grant select, insert, update, delete on table public.org_campaign_contents to service_role;

-- Optional Shopify tables (ignore if not created yet)
do $$
begin
  if to_regclass('public.shopify_connections') is not null then
    execute 'grant select, insert, update, delete on table public.shopify_connections to service_role';
  end if;
  if to_regclass('public.shopify_change_log') is not null then
    execute 'grant select, insert, update, delete on table public.shopify_change_log to service_role';
  end if;
end $$;

-- Verify (readonly expectation: all true for service_role)
-- select
--   has_table_privilege('service_role', 'public.organizations', 'INSERT') as org_insert,
--   has_table_privilege('service_role', 'public.organization_members', 'INSERT') as member_insert,
--   has_table_privilege('service_role', 'public.establishments', 'INSERT') as est_insert;
