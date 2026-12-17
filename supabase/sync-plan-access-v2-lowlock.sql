-- =============================================================================
-- LOW-LOCK variant of sync-plan-access-v2.sql step 1 (creations_tool_check)
-- Target: Production syptbvgoahwbhxqotmdr — DO NOT APPLY without human GO
-- Preview rehearsal used the original DROP+ADD; this file is the Prod-safer path.
--
-- Strategy:
--   1) ADD new CHECK as NOT VALID  → short lock, no full table scan
--   2) VALIDATE CONSTRAINT         → ShareUpdateExclusive (allows reads/writes
--                                    that don't violate; longer but less blocking)
--   3) DROP old constraint         → short lock
--
-- Then continue with the REMAINDER of sync-plan-access-v2.sql from section
-- "-- 2) Mirror tool_min_plan" onward (functions + usage_media_months).
-- Do NOT re-run the DROP/ADD CHECK block from the original file.
-- =============================================================================

begin;

-- Precondition: old constraint name exists (Prod baseline).
-- New name avoids clash during overlap window.

alter table public.creations
  add constraint creations_tool_check_v2 check (
    tool in (
      'instagram',
      'facebook',
      'descriptions',
      'publications',
      'promotions',
      'tiktok',
      'calendrier',
      'assistant',
      'visuels',
      'plv',
      'avis',
      'videos',
      'shopify'
    )
  ) not valid;

commit;

-- Separate transaction: VALIDATE (can take longer; prefer low-traffic window)
begin;
alter table public.creations validate constraint creations_tool_check_v2;
commit;

begin;
alter table public.creations drop constraint if exists creations_tool_check;
alter table public.creations rename constraint creations_tool_check_v2 to creations_tool_check;
commit;

-- Verify (readonly):
-- select conname, pg_get_constraintdef(oid), convalidated
-- from pg_constraint where conname = 'creations_tool_check';
