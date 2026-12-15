-- Commercia AI — organizations / multi-users / establishments / org marketing (V1).
-- Preview target ONLY: livffvwtlwlyrfqetbwz.supabase.co
-- NEVER run on Production (syptbvgoahwbhxqotmdr).
-- Does NOT delete existing client data.
-- Safe to re-run (IF NOT EXISTS / OR REPLACE patterns).
--
-- AUDIT (Wave 7):
--   CREATE: organizations, organization_members, organization_invitations,
--           establishments, org_campaigns, org_campaign_contents (+ indexes).
--   ALTER: creations + nullable organization_id / establishment_id (no DROP COLUMN).
--   UPDATE/DELETE/DROP: none on user data. Policies recreated via DROP POLICY IF EXISTS.
--   RLS: FORCE enabled; authenticated SELECT only via is_org_member; writes via service role.
--   SECURITY DEFINER: is_org_member, org_member_role (search_path=public; grant authenticated).
--   Legacy: nullable FKs preserve personal history; soft-attach happens in ensureBusinessOrganization.
--
-- Rollback (Preview only, manual — destructive):
--   1) drop policy creations_select; restore prior creations_select from schema.sql
--   2) alter creations drop column if exists establishment_id, organization_id;
--   3) drop tables org_campaign_contents, org_campaigns, establishments,
--      organization_invitations, organization_members, organizations cascade;
--   4) drop functions is_org_member, org_member_role;
--
-- Shared quota debit: apply add-org-shared-quotas-v1.sql AFTER this file.
--
-- Migration strategy for legacy creations:
--   Adds nullable organization_id + establishment_id on public.creations.
--   Bootstrap attaches owner's existing creations to the primary establishment
--   when a Business org is first ensured — no row deletion.
--
-- Quotas: billing remains on organizations.billing_user_id (owner). Shared pool.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.organizations (
  id uuid primary key default extensions.gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  billing_user_id uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now()
);

create unique index if not exists organizations_billing_user_uidx
  on public.organizations (billing_user_id);

create table if not exists public.organization_members (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'editor', 'viewer')),
  joined_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);

create index if not exists organization_members_user_idx
  on public.organization_members (user_id);

create table if not exists public.organization_invitations (
  id uuid primary key default extensions.gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  email text not null check (position('@' in email) > 1),
  role text not null check (role in ('admin', 'editor', 'viewer')),
  token_hash text not null,
  expires_at timestamptz not null,
  invited_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  revoked_at timestamptz
);

create index if not exists organization_invitations_org_idx
  on public.organization_invitations (organization_id, created_at desc);

create unique index if not exists organization_invitations_open_email_uidx
  on public.organization_invitations (organization_id, lower(email))
  where accepted_at is null and revoked_at is null;

create table if not exists public.establishments (
  id uuid primary key default extensions.gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 120),
  address text not null default '',
  postal_code text not null default '',
  city text not null default '',
  phone text not null default '',
  email text not null default '',
  logo_url text not null default '',
  brand_primary text not null default '#0f172a',
  brand_secondary text not null default '#38bdf8',
  description text not null default '',
  commercial_info text not null default '',
  sector text not null default '',
  is_primary boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists establishments_org_idx
  on public.establishments (organization_id, created_at desc);

create table if not exists public.org_campaigns (
  id uuid primary key default extensions.gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  establishment_id uuid references public.establishments (id) on delete set null,
  name text not null check (char_length(trim(name)) between 2 and 160),
  objective text not null default '',
  description text not null default '',
  status text not null default 'draft'
    check (status in ('draft', 'to_prepare', 'scheduled', 'in_progress', 'completed', 'archived')),
  starts_on date,
  ends_on date,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists org_campaigns_org_idx
  on public.org_campaigns (organization_id, updated_at desc);

create table if not exists public.org_campaign_contents (
  id uuid primary key default extensions.gen_random_uuid(),
  campaign_id uuid not null references public.org_campaigns (id) on delete cascade,
  title text not null default '',
  kind text not null default 'note',
  body text not null default '',
  creation_id uuid references public.creations (id) on delete set null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists org_campaign_contents_campaign_idx
  on public.org_campaign_contents (campaign_id, sort_order);

-- Legacy creations: optional tenant scope (nullable = historique personnel)
alter table public.creations
  add column if not exists organization_id uuid references public.organizations (id) on delete set null;

alter table public.creations
  add column if not exists establishment_id uuid references public.establishments (id) on delete set null;

create index if not exists creations_org_created_idx
  on public.creations (organization_id, created_at desc)
  where organization_id is not null;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.is_org_member(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = p_org
      and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.org_member_role(p_org uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select m.role
  from public.organization_members m
  where m.organization_id = p_org
    and m.user_id = (select auth.uid())
  limit 1;
$$;

revoke all on function public.is_org_member(uuid) from public, anon;
revoke all on function public.org_member_role(uuid) from public, anon;
grant execute on function public.is_org_member(uuid) to authenticated;
grant execute on function public.org_member_role(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.organizations enable row level security;
alter table public.organizations force row level security;
alter table public.organization_members enable row level security;
alter table public.organization_members force row level security;
alter table public.organization_invitations enable row level security;
alter table public.organization_invitations force row level security;
alter table public.establishments enable row level security;
alter table public.establishments force row level security;
alter table public.org_campaigns enable row level security;
alter table public.org_campaigns force row level security;
alter table public.org_campaign_contents enable row level security;
alter table public.org_campaign_contents force row level security;

revoke all on table public.organizations from public, anon, authenticated;
revoke all on table public.organization_members from public, anon, authenticated;
revoke all on table public.organization_invitations from public, anon, authenticated;
revoke all on table public.establishments from public, anon, authenticated;
revoke all on table public.org_campaigns from public, anon, authenticated;
revoke all on table public.org_campaign_contents from public, anon, authenticated;

-- Explicit service_role grants (required: service_role bypasses RLS but still needs table grants).
-- Without these, admin bootstrap fails with 42501 permission denied.
grant select, insert, update, delete on table public.organizations to service_role;
grant select, insert, update, delete on table public.organization_members to service_role;
grant select, insert, update, delete on table public.organization_invitations to service_role;
grant select, insert, update, delete on table public.establishments to service_role;
grant select, insert, update, delete on table public.org_campaigns to service_role;
grant select, insert, update, delete on table public.org_campaign_contents to service_role;

grant select on table public.organizations to authenticated;
grant select on table public.organization_members to authenticated;
grant select on table public.organization_invitations to authenticated;
grant select on table public.establishments to authenticated;
grant select on table public.org_campaigns to authenticated;
grant select on table public.org_campaign_contents to authenticated;

drop policy if exists organizations_select on public.organizations;
create policy organizations_select on public.organizations
  for select to authenticated
  using (public.is_org_member(id));

drop policy if exists organization_members_select on public.organization_members;
create policy organization_members_select on public.organization_members
  for select to authenticated
  using (public.is_org_member(organization_id));

drop policy if exists organization_invitations_select on public.organization_invitations;
create policy organization_invitations_select on public.organization_invitations
  for select to authenticated
  using (public.is_org_member(organization_id));

drop policy if exists establishments_select on public.establishments;
create policy establishments_select on public.establishments
  for select to authenticated
  using (public.is_org_member(organization_id));

drop policy if exists org_campaigns_select on public.org_campaigns;
create policy org_campaigns_select on public.org_campaigns
  for select to authenticated
  using (public.is_org_member(organization_id));

drop policy if exists org_campaign_contents_select on public.org_campaign_contents;
create policy org_campaign_contents_select on public.org_campaign_contents
  for select to authenticated
  using (
    exists (
      select 1 from public.org_campaigns c
      where c.id = campaign_id
        and public.is_org_member(c.organization_id)
    )
  );

-- Expand creations select: own rows OR org membership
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

-- Writes go through service role / Next.js APIs (no broad insert grants for org tables).
