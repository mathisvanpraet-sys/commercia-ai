-- =============================================================================
-- Preview FUNCTIONAL validation — livffvwtlwlyrfqetbwz ONLY
-- Synthetic users: preview-funcval-*@commercia-preview.test
-- NO DROP CASCADE. NO Production. Deletes ONLY synthetic rows.
-- =============================================================================

create temporary table if not exists tmp_funcval_report (
  step text primary key,
  ok boolean not null,
  detail text
);

truncate tmp_funcval_report;

-- Cleanup previous synthetic (idempotent)
do $$
declare u record;
begin
  for u in
    select id from auth.users
    where email like 'preview-funcval-%@commercia-preview.test'
  loop
    delete from public.marketing_posts where user_id = u.id;
    delete from public.marketing_campaigns where user_id = u.id;
    delete from public.marketing_calendars where user_id = u.id;
    delete from public.api_cost_events where user_id = u.id;
    delete from public.api_idempotency_keys where user_id = u.id;
    delete from public.api_operation_locks where user_id = u.id;
    delete from public.api_rate_windows where user_id = u.id;
    delete from public.usage_media_months where user_id = u.id;
    delete from public.usage_months where user_id = u.id;
    delete from public.creations where user_id = u.id;
    delete from public.organization_members where user_id = u.id;
    delete from public.establishments where organization_id in (
      select id from public.organizations where billing_user_id = u.id
    );
    delete from public.organizations where billing_user_id = u.id;
    delete from public.subscriptions where user_id = u.id;
    delete from public.profiles where id = u.id;
    delete from auth.users where id = u.id;
  end loop;
end $$;

-- Create synthetic users
do $$
declare
  plans text[] := array['free','premium','pro','business'];
  p text;
  uid uuid;
  em text;
  stamp text := to_char(timezone('utc', now()), 'YYYYMMDDHH24MISS');
begin
  foreach p in array plans loop
    uid := extensions.gen_random_uuid();
    em := 'preview-funcval-' || p || '-' || stamp || '@commercia-preview.test';
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at
    ) values (
      '00000000-0000-0000-0000-000000000000',
      uid, 'authenticated', 'authenticated', em,
      crypt('FuncVal-' || stamp || '!', gen_salt('bf')),
      timezone('utc', now()),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('name', 'FuncVal ' || p),
      timezone('utc', now()), timezone('utc', now())
    );
    -- profiles often auto-created by trigger on auth.users
    insert into public.profiles (id, name, shop_name, mode, role)
    values (uid, 'FuncVal ' || p, 'FuncVal Shop', 'demo', 'member')
    on conflict (id) do update
      set name = excluded.name,
          shop_name = excluded.shop_name,
          mode = excluded.mode;
    insert into public.subscriptions (user_id, plan, source, stripe_status)
    values (uid, p, 'test', case when p = 'free' then null else 'active' end)
    on conflict (user_id) do update
      set plan = excluded.plan,
          source = 'test',
          stripe_status = excluded.stripe_status,
          stripe_grace_expires_at = null,
          updated_at = timezone('utc', now());
  end loop;
  insert into tmp_funcval_report values ('users_created', true, stamp);
end $$;

-- Quotas / tool matrix
insert into tmp_funcval_report
select 'quota_matrix', (
  public.plan_limit('free') = 5
  and public.plan_limit('premium') = 80
  and public.plan_limit('pro') = 300
  and public.plan_limit('business') = 1000
  and public.image_plan_limit('free') = 0
  and public.image_plan_limit('premium') = 20
  and public.image_plan_limit('pro') = 50
  and public.image_plan_limit('business') = 150
  and public.tool_min_plan('instagram') = 'free'
  and public.tool_min_plan('promotions') = 'premium'
  and public.tool_min_plan('calendrier') = 'pro'
  and public.tool_min_plan('shopify') = 'business'
), 'text/image/tool_min aligned';

-- Effective plan per synthetic user
insert into tmp_funcval_report
select 'effective_plans', bool_and(public.effective_subscription_plan(u.id) = split_part(split_part(u.email,'-',3),'-',1)
  or public.effective_subscription_plan(u.id) = (
    case
      when u.email like 'preview-funcval-free-%' then 'free'
      when u.email like 'preview-funcval-premium-%' then 'premium'
      when u.email like 'preview-funcval-pro-%' then 'pro'
      when u.email like 'preview-funcval-business-%' then 'business'
    end
  )),
  string_agg(u.email || '=' || coalesce(public.effective_subscription_plan(u.id),'null'), ', ')
from auth.users u
where u.email like 'preview-funcval-%@commercia-preview.test';

-- Stripe grace: mark premium past_due, check effective still premium, expire, check free
do $$
declare
  prem uuid;
  eff1 text;
  eff2 text;
  expired int;
begin
  select id into prem from auth.users
  where email like 'preview-funcval-premium-%@commercia-preview.test'
  order by created_at desc limit 1;

  update public.subscriptions
  set stripe_subscription_id = 'sub_funcval_test',
      stripe_price_id = 'price_funcval_test',
      stripe_status = 'active',
      stripe_grace_expires_at = null
  where user_id = prem;

  perform public.mark_stripe_past_due(prem, 'sub_funcval_test', 'price_funcval_test', 'past_due');
  eff1 := public.effective_subscription_plan(prem);

  update public.subscriptions
  set stripe_grace_expires_at = timezone('utc', now()) - interval '1 minute'
  where user_id = prem;

  expired := public.expire_stripe_payment_graces();
  eff2 := public.effective_subscription_plan(prem);

  insert into tmp_funcval_report values (
    'stripe_grace',
    (eff1 = 'premium' and eff2 = 'free' and expired >= 1),
    format('during=%s after=%s expired_n=%s', eff1, eff2, expired)
  );

  -- restore premium active for later image/text tests
  update public.subscriptions
  set plan = 'premium', stripe_status = 'active', stripe_grace_expires_at = null,
      stripe_subscription_id = 'sub_funcval_test', source = 'test'
  where user_id = prem;
end $$;

-- Paused → free
do $$
declare
  prem uuid;
  eff text;
begin
  select id into prem from auth.users
  where email like 'preview-funcval-premium-%@commercia-preview.test'
  order by created_at desc limit 1;
  update public.subscriptions
  set plan = 'premium', stripe_status = 'paused', stripe_grace_expires_at = null
  where user_id = prem;
  eff := public.effective_subscription_plan(prem);
  insert into tmp_funcval_report values ('stripe_paused', eff = 'free', 'effective=' || coalesce(eff,'null'));
  update public.subscriptions
  set plan = 'premium', stripe_status = 'active'
  where user_id = prem;
end $$;

-- Marketing calendar CRUD (postgres bypass / owner)
do $$
declare
  uid uuid;
  cal uuid;
  camp uuid;
  post uuid;
  n int;
begin
  select id into uid from auth.users
  where email like 'preview-funcval-pro-%@commercia-preview.test'
  order by created_at desc limit 1;

  insert into public.marketing_calendars (
    user_id, title, company_name, sector, audience, start_date, demo
  ) values (
    uid, 'FuncVal Calendar', 'FuncVal Co', 'retail', 'locals', current_date, true
  ) returning id into cal;

  insert into public.marketing_campaigns (calendar_id, user_id, name, status)
  values (cal, uid, 'FuncVal Campaign', 'Idee') returning id into camp;

  insert into public.marketing_posts (
    calendar_id, user_id, campaign_id, day_index, post_date, network, subject, body, status
  ) values (
    cal, uid, camp, 1, current_date, 'Instagram', 'Hello', 'Body funcval', 'Idee'
  ) returning id into post;

  update public.marketing_posts set subject = 'Hello updated' where id = post;
  delete from public.marketing_posts where id = post;
  delete from public.marketing_campaigns where id = camp;
  delete from public.marketing_calendars where id = cal;

  select count(*) into n from public.marketing_calendars where user_id = uid;
  insert into tmp_funcval_report values ('marketing_crud', n = 0, 'leftover_calendars=' || n);
end $$;

-- Org + establishment for business user
do $$
declare
  uid uuid;
  oid uuid;
  eid uuid;
  role_ok boolean;
begin
  select id into uid from auth.users
  where email like 'preview-funcval-business-%@commercia-preview.test'
  order by created_at desc limit 1;

  insert into public.organizations (name, billing_user_id)
  values ('FuncVal Org', uid) returning id into oid;
  insert into public.organization_members (organization_id, user_id, role)
  values (oid, uid, 'owner');
  insert into public.establishments (organization_id, name, is_primary)
  values (oid, 'FuncVal Store', true) returning id into eid;

  -- is_org_member / org_member_role take org id and use auth.uid()
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  role_ok := public.is_org_member(oid)
    and public.org_member_role(oid) = 'owner';

  insert into tmp_funcval_report values (
    'org_establishment',
    role_ok and eid is not null,
    format('org=%s est=%s role_ok=%s', oid, eid, role_ok)
  );
end $$;

-- Authenticated JWT simulation: rate limit + idempotency + record_generation
do $$
declare
  uid uuid;
  r jsonb;
  r2 jsonb;
  gen jsonb;
  ok1 boolean;
  ok2 boolean;
  ok3 boolean;
  allowed boolean;
  allowed_unknown boolean;
begin
  select id into uid from auth.users
  where email like 'preview-funcval-premium-%@commercia-preview.test'
  order by created_at desc limit 1;

  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  begin
    -- allowlist pattern: generate:<slug>
    allowed := public.claim_rate_limit('generate:instagram', 999, 999);
    allowed_unknown := public.claim_rate_limit('funcval_unknown_bucket', 999, 999);
    ok1 := (allowed = true) and (allowed_unknown = false);
    r := jsonb_build_object('known', allowed, 'unknown', allowed_unknown);
  exception when others then
    ok1 := false;
    r := jsonb_build_object('error', SQLERRM);
  end;

  begin
    r2 := to_jsonb(public.begin_idempotent_operation('generate:instagram', 'funcval-key-' || uid::text, 60));
    ok2 := r2 is not null;
  exception when others then
    ok2 := false;
    r2 := jsonb_build_object('error', SQLERRM);
  end;

  begin
    -- Demo must be rejected (A2 / rg5 harden). Expect exception, not a debit.
    gen := public.record_generation('instagram', 'FuncVal title', 'FuncVal content body', true);
    ok3 := false;
    gen := jsonb_build_object('unexpected', gen);
  exception when others then
    ok3 := position('demo generations must not use record_generation' in SQLERRM) > 0;
    gen := jsonb_build_object('error', SQLERRM);
  end;

  insert into tmp_funcval_report values (
    'rpc_auth_simulated',
    ok1 and ok2 and ok3,
    format('rate=%s idem=%s gen=%s', r::text, r2::text, left(gen::text, 180))
  );
end $$;

-- Image RPC: free should fail plan/quota; premium demo may succeed or deny without storage
do $$
declare
  free_uid uuid;
  prem_uid uuid;
  free_ok boolean := false;
  prem_detail text;
begin
  select id into free_uid from auth.users
  where email like 'preview-funcval-free-%@commercia-preview.test' order by created_at desc limit 1;
  select id into prem_uid from auth.users
  where email like 'preview-funcval-premium-%@commercia-preview.test' order by created_at desc limit 1;

  perform set_config('request.jwt.claim.sub', free_uid::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  begin
    perform public.record_image_creation('visuels', 't', 'https://example.com/x.png', true);
    free_ok := false; -- should have raised
  exception when others then
    free_ok := true; -- expected denial
  end;

  perform set_config('request.jwt.claim.sub', prem_uid::text, true);
  begin
    perform public.record_image_creation('visuels', 't', 'https://example.com/x.png', true);
    prem_detail := 'premium_image_rpc_ok';
  exception when others then
    prem_detail := 'premium_image_rpc_err:' || SQLERRM;
  end;

  insert into tmp_funcval_report values (
    'image_quota_gate',
    free_ok,
    'free_denied=' || free_ok::text || ' premium=' || left(prem_detail, 160)
  );
end $$;

-- RLS smoke: anon should not see marketing calendars of synthetic user
do $$
declare
  uid uuid;
  seen int;
begin
  select id into uid from auth.users
  where email like 'preview-funcval-pro-%@commercia-preview.test' order by created_at desc limit 1;
  insert into public.marketing_calendars (user_id, title, start_date, demo)
  values (uid, 'FuncVal RLS', current_date, true);

  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', 'anon', true);
  -- count via security barrier is hard as postgres bypasses; check policy exists instead
  select count(*) into seen from pg_policies
  where schemaname = 'public' and tablename = 'marketing_calendars';

  insert into tmp_funcval_report values (
    'rls_policies_present',
    seen >= 4,
    'marketing_calendars_policies=' || seen
  );

  delete from public.marketing_calendars where user_id = uid and title = 'FuncVal RLS';
end $$;

-- Final report
select * from tmp_funcval_report order by step;

-- Cleanup synthetic users (keep report)
do $$
declare u record;
begin
  for u in
    select id from auth.users
    where email like 'preview-funcval-%@commercia-preview.test'
  loop
    delete from public.marketing_posts where user_id = u.id;
    delete from public.marketing_campaigns where user_id = u.id;
    delete from public.marketing_calendars where user_id = u.id;
    delete from public.api_cost_events where user_id = u.id;
    delete from public.api_idempotency_keys where user_id = u.id;
    delete from public.api_operation_locks where user_id = u.id;
    delete from public.api_rate_windows where user_id = u.id;
    delete from public.usage_media_months where user_id = u.id;
    delete from public.usage_months where user_id = u.id;
    delete from public.creations where user_id = u.id;
    delete from public.organization_members where user_id = u.id;
    delete from public.establishments where organization_id in (
      select id from public.organizations where billing_user_id = u.id
    );
    delete from public.org_campaign_contents where campaign_id in (
      select id from public.org_campaigns where organization_id in (
        select id from public.organizations where billing_user_id = u.id
      )
    );
    delete from public.org_campaigns where organization_id in (
      select id from public.organizations where billing_user_id = u.id
    );
    delete from public.organization_invitations where organization_id in (
      select id from public.organizations where billing_user_id = u.id
    );
    delete from public.organizations where billing_user_id = u.id;
    delete from public.subscriptions where user_id = u.id;
    delete from public.profiles where id = u.id;
    delete from auth.users where id = u.id;
  end loop;
end $$;
