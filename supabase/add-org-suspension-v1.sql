-- Commercia AI — organization suspension flag.
-- Preview only: livffvwtlwlyrfqetbwz.supabase.co
-- NEVER apply on Production (syptbvgoahwbhxqotmdr).
-- DO NOT APPLY without explicit human GO.
-- Does NOT delete client data. Does NOT weaken RLS.
-- Does NOT drop any function.
--
-- Apply BEFORE supabase/add-org-suspension-apply-v1.sql
-- and BEFORE supabase/add-org-active-billing-v1.sql.
-- Column rollback (only if every suspended_at is null):
--   supabase/rollback-org-suspension-v1.sql
-- Writes remain service_role only. Authenticated users keep SELECT via is_org_member.
--
-- Locking: ADD COLUMN / CREATE INDEX take short ACCESS EXCLUSIVE / SHARE locks.
-- Existing rows keep suspended_at NULL (organization remains active).

begin;

alter table public.organizations
  add column if not exists suspended_at timestamptz;

comment on column public.organizations.suspended_at is
  'When set, the organization is suspended and must fail closed for members (HTTP 410).';

create index if not exists organizations_suspended_at_idx
  on public.organizations (suspended_at)
  where suspended_at is not null;

commit;
