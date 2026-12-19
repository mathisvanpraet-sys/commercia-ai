-- Rollback of add-org-suspension-v1.sql
-- Preview only. NEVER Production. DO NOT APPLY without explicit human GO.
-- Drops suspended_at only when every organization is unsuspended.
-- Does not delete organization rows or client content.
-- Apply AFTER rollback-org-active-billing-v1.sql and rollback-org-suspension-apply-v1.sql,
-- because billing / suspend helpers read suspended_at.
-- If any suspended_at is set, this script refuses: dropping the column would lose that flag.

begin;

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'organizations'
      and column_name = 'suspended_at'
  ) and exists (
    select 1 from public.organizations where suspended_at is not null
  ) then
    raise exception 'refuse drop suspended_at while a suspension flag is set';
  end if;
end $$;

drop index if exists public.organizations_suspended_at_idx;

alter table public.organizations
  drop column if exists suspended_at;

commit;
