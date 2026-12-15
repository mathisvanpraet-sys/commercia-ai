-- OPTIONAL migration — DO NOT apply without explicit owner confirmation.
-- Preview project only: livffvwtlwlyrfqetbwz
-- Never run on Production (syptbvgoahwbhxqotmdr).
--
-- Purpose: enforce at most one primary establishment per organization among active rows.
-- App already clears previous primary before set (PATCH isPrimary). This index is defense in depth.

-- Pre-check (read-only): orgs with more than one primary
-- select organization_id, count(*) from establishments
-- where is_primary = true and archived_at is null
-- group by organization_id having count(*) > 1;

create unique index if not exists establishments_one_primary_per_org
  on public.establishments (organization_id)
  where is_primary = true and archived_at is null;

-- Optional: one membership per user (enforces single-org model used by the app)
-- Pre-check: select user_id, count(*) from organization_members group by user_id having count(*) > 1;
-- create unique index if not exists organization_members_one_org_per_user
--   on public.organization_members (user_id);

-- Rollback (if needed):
-- drop index if exists establishments_one_primary_per_org;
