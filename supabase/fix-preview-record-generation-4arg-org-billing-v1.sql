-- Commercia AI — close the Preview 4-arg record_generation billing bypass.
-- Preview only: livffvwtlwlyrfqetbwz.supabase.co
-- NEVER apply on Production (syptbvgoahwbhxqotmdr).
-- DO NOT APPLY without explicit human GO.
--
-- Live Preview 2026-12-19:
--   record_generation(text,text,text,boolean) still exists and is executable by authenticated.
--   That body debits auth.uid() personally and never calls org_billing_for_user.
--   App Preview routes send the 5th arg, but any authenticated client can omit it.
--
-- This script keeps the historical 4-arg signature so old callers still resolve.
-- It does NOT drop any overload.
-- The 4-arg body becomes a wrapper onto the org-aware 5-arg overload.
-- Personal users with 0 membership keep the personal billing pool via the 5-arg path.
-- Org members are billed on the organization pool and cannot skip role / quota checks.
--
-- Apply order with the other prepared Preview scripts:
--   0) this file (priority; 5-arg already live)
--   1) add-org-suspension-v1.sql
--   2) add-org-suspension-apply-v1.sql
--   3) add-org-active-billing-v1.sql
--
-- Rollback (reopens the personal bypass): supabase/rollback-preview-record-generation-4arg-v1.sql

begin;

do $$
begin
  if to_regprocedure('public.record_generation(text,text,text,boolean,uuid)') is null then
    raise exception 'record_generation 5-arg required before wrapping 4-arg';
  end if;
end $$;

create or replace function public.record_generation(
  p_tool text,
  p_title text,
  p_content text,
  p_demo boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.record_generation(p_tool, p_title, p_content, p_demo, null::uuid);
end;
$$;

revoke all on function public.record_generation(text, text, text, boolean) from public, anon;
grant execute on function public.record_generation(text, text, text, boolean) to authenticated;

commit;
