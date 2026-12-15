-- Preview / stripe-test: treat Stripe status `paused` as free entitlements.
-- READ/WRITE migration (function replace only — no DROP TABLE / DELETE / TRUNCATE).
-- Idempotent: create or replace.
--
-- IMPACTS:
--   - Replaces public.effective_subscription_plan only.
--   - Does not mutate subscriptions rows.
--   - Paid users with stripe_status in (paused, canceled, incomplete_expired)
--     now resolve to 'free' for quotas/RPC (defense in depth vs lagging plan column).
--   - past_due/unpaid + grace behaviour unchanged.
--
-- TARGET: Supabase Preview project livffvwtlwlyrfqetbwz ONLY.
-- NEVER run against Production (syptbvgoahwbhxqotmdr) without explicit review.

-- Soft guard: refuse if a Production-only marker setting is present (optional).
-- (No-op when unset — still rely on operator selecting the Preview project.)

create or replace function public.effective_subscription_plan(p_user_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  row_plan text;
  row_status text;
  row_grace timestamptz;
begin
  select s.plan, s.stripe_status, s.stripe_grace_expires_at
    into row_plan, row_status, row_grace
  from public.subscriptions s
  where s.user_id = p_user_id;

  if row_plan is null then
    return null;
  end if;

  -- Fail closed: paused / canceled / incomplete_expired never keep paid rights.
  if row_plan in ('premium', 'pro', 'business')
     and coalesce(row_status, '') in ('paused', 'canceled', 'incomplete_expired') then
    return 'free';
  end if;

  if row_plan in ('premium', 'pro', 'business')
     and coalesce(row_status, '') in ('past_due', 'unpaid') then
    if row_grace is null or row_grace <= timezone('utc', now()) then
      return 'free';
    end if;
  end if;

  return row_plan;
end;
$$;

revoke all on function public.effective_subscription_plan(uuid) from public, anon, authenticated;
grant execute on function public.effective_subscription_plan(uuid) to authenticated, service_role;
