-- Image creation RPC + private Storage bucket (Preview first).
-- Apply manually in the Supabase SQL Editor of the TARGET project only.
-- Prerequisite: sync-plan-access-v2.sql (usage_media_months, image_plan_limit,
--   tool_min_plan, effective_subscription_plan, creations tool check).
-- Does NOT modify record_generation (text).
-- Safe to re-run.

begin;

-- 1) Quota + history in one transaction (debit only when this function succeeds)
create or replace function public.record_image_creation(
  p_tool text,
  p_title text,
  p_content text,
  p_demo boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  current_plan text;
  required_plan text;
  usage_period text := to_char(timezone('utc', now()), 'YYYY-MM');
  used integer;
  monthly_limit integer;
  creation_id uuid;
begin
  if uid is null then
    raise exception 'authentication required';
  end if;

  if p_title is null or length(btrim(p_title)) = 0 or length(p_title) > 400 then
    raise exception 'invalid title';
  end if;
  if p_content is null or length(btrim(p_content)) = 0 or length(p_content) > 20000 then
    raise exception 'invalid content';
  end if;

  required_plan := public.tool_min_plan(p_tool);
  if required_plan is null then
    raise exception 'unknown tool';
  end if;

  update public.subscriptions
  set
    plan = 'free',
    source = 'stripe',
    stripe_customer_id = null,
    stripe_subscription_id = null,
    stripe_price_id = null,
    stripe_status = 'canceled',
    stripe_grace_expires_at = null,
    updated_at = now()
  where user_id = uid
    and plan in ('premium', 'pro', 'business')
    and stripe_status in ('past_due', 'unpaid')
    and stripe_grace_expires_at is not null
    and stripe_grace_expires_at <= timezone('utc', now());

  current_plan := public.effective_subscription_plan(uid);
  if current_plan is null then
    raise exception 'account not found';
  end if;
  if public.plan_rank(current_plan) < public.plan_rank(required_plan) then
    raise exception 'plan does not include this tool';
  end if;

  monthly_limit := public.image_plan_limit(current_plan);
  if monthly_limit <= 0 then
    raise exception 'image quota not available on this plan';
  end if;

  insert into public.usage_media_months (user_id, period, image_count, video_count)
  values (uid, usage_period, 0, 0)
  on conflict (user_id, period) do nothing;

  select image_count into used
  from public.usage_media_months
  where user_id = uid and period = usage_period
  for update;

  if used is null then
    raise exception 'quota row missing';
  end if;
  if used >= monthly_limit then
    raise exception 'monthly image quota reached';
  end if;

  update public.usage_media_months
  set image_count = image_count + 1
  where user_id = uid and period = usage_period;

  insert into public.creations (user_id, tool, title, content, demo)
  values (uid, p_tool, btrim(p_title), p_content, coalesce(p_demo, false))
  returning id into creation_id;

  return jsonb_build_object(
    'id', creation_id,
    'used', used + 1,
    'limit', monthly_limit,
    'remaining', monthly_limit - used - 1
  );
end;
$$;

revoke all on function public.record_image_creation(text, text, text, boolean) from public, anon;
grant execute on function public.record_image_creation(text, text, text, boolean) to authenticated;

commit;

-- 2) Private Storage bucket for generated ads (outside the transaction above:
--    storage catalog may live outside public).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'creation-images',
  'creation-images',
  false,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp']::text[]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists creation_images_select_own on storage.objects;
create policy creation_images_select_own
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'creation-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists creation_images_delete_own on storage.objects;
create policy creation_images_delete_own
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'creation-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Uploads go through the service role from the Next.js API (bypasses RLS).
-- No insert policy for authenticated: prevents client-side quota bypass via fake files.
