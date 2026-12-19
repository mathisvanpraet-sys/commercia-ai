-- Read-only Preview pre-check. NEVER run on Production.
-- Safe BEFORE any of the prepared migrations. Does not modify data.
-- One JSON grid: signatures, owners, SECURITY DEFINER, search_path, EXECUTE,
-- table grants, RLS, helpers, suspended_at, historical overloads, TS compatibility.
-- Function bodies are read through to_regprocedure so a missing signature cannot 42883.

select jsonb_pretty(jsonb_build_object(
  'phase', 'pre',
  'suspended_at_present', exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'organizations' and column_name = 'suspended_at'
  ),
  'signatures', jsonb_build_object(
    'org_billing_1arg', to_regprocedure('public.org_billing_for_user(uuid)') is not null,
    'org_billing_2arg', to_regprocedure('public.org_billing_for_user(uuid,uuid)') is not null,
    'rg4', to_regprocedure('public.record_generation(text,text,text,boolean)') is not null,
    'rg5', to_regprocedure('public.record_generation(text,text,text,boolean,uuid)') is not null,
    'rg6', to_regprocedure('public.record_generation(text,text,text,boolean,uuid,uuid)') is not null,
    'img4', to_regprocedure('public.record_image_creation(text,text,text,boolean)') is not null,
    'img5', to_regprocedure('public.record_image_creation(text,text,text,boolean,uuid)') is not null,
    'img6', to_regprocedure('public.record_image_creation(text,text,text,boolean,uuid,uuid)') is not null,
    'vid5', to_regprocedure('public.record_video_creation(text,text,text,boolean,uuid)') is not null,
    'vid6', to_regprocedure('public.record_video_creation(text,text,text,boolean,uuid,uuid)') is not null,
    'admin4', to_regprocedure('public.record_admin_generation(text,text,text,boolean)') is not null,
    'suspend_fn', to_regprocedure('public.org_set_suspended(uuid,boolean)') is not null
  ),
  'functions', (
    select jsonb_agg(jsonb_build_object(
      'proname', p.proname,
      'args', pg_get_function_identity_arguments(p.oid),
      'owner', pg_get_userbyid(p.proowner),
      'security_definer', p.prosecdef,
      'search_path', (
        select split_part(cfg, '=', 2)
        from unnest(coalesce(p.proconfig, array[]::text[])) cfg
        where cfg like 'search_path=%'
      ),
      'auth_execute', has_function_privilege('authenticated', p.oid, 'EXECUTE'),
      'anon_execute', has_function_privilege('anon', p.oid, 'EXECUTE'),
      'service_role_execute', has_function_privilege('service_role', p.oid, 'EXECUTE')
    ) order by p.proname, pg_get_function_identity_arguments(p.oid))
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'org_billing_for_user',
        'record_generation',
        'record_image_creation',
        'record_video_creation',
        'record_admin_generation',
        'org_set_suspended'
      )
  ),
  'rg4_personal_bypass', case
    when to_regprocedure('public.record_generation(text,text,text,boolean)') is null then null
    else jsonb_build_object(
      'calls_5arg', position(
        'record_generation(p_tool, p_title, p_content, p_demo, null::uuid)'
        in pg_get_functiondef(to_regprocedure('public.record_generation(text,text,text,boolean)'))
      ) > 0,
      'calls_org_billing', position(
        'org_billing_for_user'
        in pg_get_functiondef(to_regprocedure('public.record_generation(text,text,text,boolean)'))
      ) > 0,
      'personal_usage', position(
        'where user_id = uid'
        in pg_get_functiondef(to_regprocedure('public.record_generation(text,text,text,boolean)'))
      ) > 0
    )
  end,
  'billing_1arg_limit_1', case
    when to_regprocedure('public.org_billing_for_user(uuid)') is null then null
    else position(
      'limit 1'
      in lower(pg_get_functiondef(to_regprocedure('public.org_billing_for_user(uuid)')))
    ) > 0
  end,
  'rg5_calls_org_billing', case
    when to_regprocedure('public.record_generation(text,text,text,boolean,uuid)') is null then null
    else position(
      'org_billing_for_user'
      in pg_get_functiondef(to_regprocedure('public.record_generation(text,text,text,boolean,uuid)'))
    ) > 0
  end,
  'img5_calls_org_billing', case
    when to_regprocedure('public.record_image_creation(text,text,text,boolean,uuid)') is null then null
    else position(
      'org_billing_for_user'
      in pg_get_functiondef(to_regprocedure('public.record_image_creation(text,text,text,boolean,uuid)'))
    ) > 0
  end,
  'vid5_calls_org_billing', case
    when to_regprocedure('public.record_video_creation(text,text,text,boolean,uuid)') is null then null
    else position(
      'org_billing_for_user'
      in pg_get_functiondef(to_regprocedure('public.record_video_creation(text,text,text,boolean,uuid)'))
    ) > 0
  end,
  'helpers', jsonb_build_object(
    'effective_subscription_plan', to_regprocedure('public.effective_subscription_plan(uuid)') is not null,
    'plan_rank', to_regprocedure('public.plan_rank(text)') is not null,
    'tool_min_plan', to_regprocedure('public.tool_min_plan(text)') is not null,
    'plan_limit', to_regprocedure('public.plan_limit(text)') is not null,
    'image_plan_limit', to_regprocedure('public.image_plan_limit(text)') is not null,
    'video_plan_limit', to_regprocedure('public.video_plan_limit(text)') is not null,
    'is_org_member', to_regprocedure('public.is_org_member(uuid)') is not null
  ),
  'tables', (
    select jsonb_agg(jsonb_build_object(
      'relname', c.relname,
      'owner', pg_get_userbyid(c.relowner),
      'rls', c.relrowsecurity,
      'force_rls', c.relforcerowsecurity,
      'auth_select', has_table_privilege('authenticated', c.oid, 'SELECT'),
      'auth_insert', has_table_privilege('authenticated', c.oid, 'INSERT'),
      'auth_update', has_table_privilege('authenticated', c.oid, 'UPDATE'),
      'auth_delete', has_table_privilege('authenticated', c.oid, 'DELETE'),
      'anon_select', has_table_privilege('anon', c.oid, 'SELECT'),
      'sr_select', has_table_privilege('service_role', c.oid, 'SELECT'),
      'sr_insert', has_table_privilege('service_role', c.oid, 'INSERT'),
      'sr_update', has_table_privilege('service_role', c.oid, 'UPDATE'),
      'sr_delete', has_table_privilege('service_role', c.oid, 'DELETE')
    ) order by c.relname)
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
      and c.relname in ('subscriptions', 'creations', 'organizations', 'organization_members')
  ),
  'policies', (
    select jsonb_agg(jsonb_build_object(
      'table', c.relname,
      'policy', pol.polname,
      'cmd', pol.polcmd,
      'roles', (select array_agg(r.rolname order by r.rolname) from pg_roles r where r.oid = any (pol.polroles)),
      'using', pg_get_expr(pol.polqual, pol.polrelid)
    ) order by c.relname, pol.polname)
    from pg_policy pol
    join pg_class c on c.oid = pol.polrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname in ('subscriptions', 'creations', 'organizations', 'organization_members')
  ),
  'ts_compat', jsonb_build_object(
    'preview_record_generation_5arg', to_regprocedure('public.record_generation(text,text,text,boolean,uuid)') is not null,
    'preview_record_image_5arg', to_regprocedure('public.record_image_creation(text,text,text,boolean,uuid)') is not null,
    'preview_record_video_5arg', to_regprocedure('public.record_video_creation(text,text,text,boolean,uuid)') is not null,
    'admin_rpc_4arg', to_regprocedure('public.record_admin_generation(text,text,text,boolean)') is not null,
    'rg4_kept_for_historical_callers', to_regprocedure('public.record_generation(text,text,text,boolean)') is not null
  )
)) as precheck;
