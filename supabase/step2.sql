-- Step 2 lock. Safe to run on the existing project.
-- Drops the self-service functions if they were created.
-- Does not delete rows, tables, or accounts.

drop function if exists public.set_own_plan(text);
drop function if exists public.reset_own_usage();

revoke update, insert, delete on table public.subscriptions from public, anon, authenticated;
revoke insert, update, delete on table public.usage_months from public, anon, authenticated;

revoke all on function public.set_plan(uuid, text) from public, anon, authenticated;
grant execute on function public.set_plan(uuid, text) to service_role;
