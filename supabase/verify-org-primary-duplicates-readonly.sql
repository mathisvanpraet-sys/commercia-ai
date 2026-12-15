-- =============================================================================
-- Wave 8 — lecture seule : doublons d'établissements principaux (Preview ONLY)
-- Target: livffvwtlwlyrfqetbwz — NEVER Production
-- Run BEFORE considering add-org-primary-unique-v1.sql
-- No DDL / DML
-- =============================================================================

-- Orgs with more than one active primary (must be empty before unique index)
select
  organization_id,
  count(*) as primary_count,
  array_agg(id order by created_at) as establishment_ids
from public.establishments
where is_primary = true
  and archived_at is null
group by organization_id
having count(*) > 1;

-- Orgs with zero active primary (data hygiene — not blocked by the index)
select o.id as organization_id, o.name
from public.organizations o
left join public.establishments e
  on e.organization_id = o.id
 and e.is_primary = true
 and e.archived_at is null
group by o.id, o.name
having count(e.id) = 0;

-- Users in more than one org (relevant if enabling members unique index later)
select user_id, count(*) as org_count
from public.organization_members
group by user_id
having count(*) > 1;
