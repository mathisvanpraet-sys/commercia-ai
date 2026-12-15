-- Preview / stripe-test: treat Stripe status `paused` as free entitlements.
-- READ/WRITE migration (function replace only). NEVER run against Production without review.
-- Idempotent: create or replace.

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
