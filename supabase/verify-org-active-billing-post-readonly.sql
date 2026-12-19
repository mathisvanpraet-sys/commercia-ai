-- Read-only Preview post-check. NEVER run on Production.
-- Safe to run after the prepared migrations. Missing objects return false instead of erroring.
-- Resolve signatures with to_regprocedure only. A missing-signature cast can be
-- evaluated at plan time and raise 42883 even inside CASE.
-- Expect: suspended_at; org_set_suspended; billing 1+2 arg; 5-arg kept; 6-arg added;
-- 4-arg kept and wrapped onto 5-arg; 5-arg wrappers call 6-arg; 6-arg calls billing;
-- no LIMIT 1; authenticated EXECUTE; service_role billing denied.

select jsonb_pretty(jsonb_build_object(
  'phase', 'post',
  'suspended_at_present', exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'organizations' and column_name = 'suspended_at'
  ),
  'signatures', jsonb_build_object(
    'org_billing_1arg', to_regprocedure('public.org_billing_for_user(uuid)') is not null,
    'org_billing_2arg', to_regprocedure('public.org_billing_for_user(uuid,uuid)') is not null,
    'rg4_kept', to_regprocedure('public.record_generation(text,text,text,boolean)') is not null,
    'rg5_kept', to_regprocedure('public.record_generation(text,text,text,boolean,uuid)') is not null,
    'rg6', to_regprocedure('public.record_generation(text,text,text,boolean,uuid,uuid)') is not null,
    'img5_kept', to_regprocedure('public.record_image_creation(text,text,text,boolean,uuid)') is not null,
    'img6', to_regprocedure('public.record_image_creation(text,text,text,boolean,uuid,uuid)') is not null,
    'vid5_kept', to_regprocedure('public.record_video_creation(text,text,text,boolean,uuid)') is not null,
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
  'billing_1arg_no_limit_1', coalesce(
    position(
      'limit 1'
      in lower(pg_get_functiondef(to_regprocedure('public.org_billing_for_user(uuid)')))
    ) = 0,
    false
  ),
  'billing_2arg_fail_closed', coalesce(
    position(
      'organization selection required'
      in pg_get_functiondef(to_regprocedure('public.org_billing_for_user(uuid,uuid)'))
    ) > 0,
    false
  ),
  'billing_binds_caller', coalesce(
    position(
      'auth.uid()'
      in pg_get_functiondef(to_regprocedure('public.org_billing_for_user(uuid,uuid)'))
    ) > 0,
    false
  ),
  'billing_1arg_wraps_2arg', coalesce(
    position(
      'org_billing_for_user(p_user, null)'
      in pg_get_functiondef(to_regprocedure('public.org_billing_for_user(uuid)'))
    ) > 0,
    false
  ),
  'billing_2arg_forbids_foreign', coalesce(
    position(
      'organization forbidden'
      in pg_get_functiondef(to_regprocedure('public.org_billing_for_user(uuid,uuid)'))
    ) > 0,
    false
  ),
  'billing_2arg_blocks_suspended', coalesce(
    position(
      'organization suspended'
      in pg_get_functiondef(to_regprocedure('public.org_billing_for_user(uuid,uuid)'))
    ) > 0,
    false
  ),
  'rg4_wrapped_to_5arg', coalesce(
    position(
      'record_generation(p_tool, p_title, p_content, p_demo, null::uuid)'
      in pg_get_functiondef(to_regprocedure('public.record_generation(text,text,text,boolean)'))
    ) > 0
    and position(
      'where user_id = uid'
      in pg_get_functiondef(to_regprocedure('public.record_generation(text,text,text,boolean)'))
    ) = 0,
    false
  ),
  'rg5_wraps_6arg', coalesce(
    position(
      'record_generation(p_tool, p_title, p_content, p_demo, p_establishment_id, null)'
      in pg_get_functiondef(to_regprocedure('public.record_generation(text,text,text,boolean,uuid)'))
    ) > 0,
    false
  ),
  'img5_wraps_6arg', coalesce(
    position(
      'record_image_creation(p_tool, p_title, p_content, p_demo, p_establishment_id, null)'
      in pg_get_functiondef(to_regprocedure('public.record_image_creation(text,text,text,boolean,uuid)'))
    ) > 0,
    false
  ),
  'vid5_wraps_6arg', coalesce(
    position(
      'record_video_creation(p_tool, p_title, p_content, p_demo, p_establishment_id, null)'
      in pg_get_functiondef(to_regprocedure('public.record_video_creation(text,text,text,boolean,uuid)'))
    ) > 0,
    false
  ),
  'rg6_calls_billing', coalesce(
    position(
      'org_billing_for_user(uid, p_organization_id)'
      in pg_get_functiondef(to_regprocedure('public.record_generation(text,text,text,boolean,uuid,uuid)'))
    ) > 0,
    false
  ),
  'img6_calls_billing', coalesce(
    position(
      'org_billing_for_user(uid, p_organization_id)'
      in pg_get_functiondef(to_regprocedure('public.record_image_creation(text,text,text,boolean,uuid,uuid)'))
    ) > 0,
    false
  ),
  'vid6_calls_billing', coalesce(
    position(
      'org_billing_for_user(uid, p_organization_id)'
      in pg_get_functiondef(to_regprocedure('public.record_video_creation(text,text,text,boolean,uuid,uuid)'))
    ) > 0,
    false
  ),
  'rg5_chain_to_billing', coalesce(
    position(
      'record_generation(p_tool, p_title, p_content, p_demo, p_establishment_id, null)'
      in pg_get_functiondef(to_regprocedure('public.record_generation(text,text,text,boolean,uuid)'))
    ) > 0
    and position(
      'org_billing_for_user(uid, p_organization_id)'
      in pg_get_functiondef(to_regprocedure('public.record_generation(text,text,text,boolean,uuid,uuid)'))
    ) > 0,
    false
  ),
  'img5_chain_to_billing', coalesce(
    position(
      'record_image_creation(p_tool, p_title, p_content, p_demo, p_establishment_id, null)'
      in pg_get_functiondef(to_regprocedure('public.record_image_creation(text,text,text,boolean,uuid)'))
    ) > 0
    and position(
      'org_billing_for_user(uid, p_organization_id)'
      in pg_get_functiondef(to_regprocedure('public.record_image_creation(text,text,text,boolean,uuid,uuid)'))
    ) > 0,
    false
  ),
  'vid5_chain_to_billing', coalesce(
    position(
      'record_video_creation(p_tool, p_title, p_content, p_demo, p_establishment_id, null)'
      in pg_get_functiondef(to_regprocedure('public.record_video_creation(text,text,text,boolean,uuid)'))
    ) > 0
    and position(
      'org_billing_for_user(uid, p_organization_id)'
      in pg_get_functiondef(to_regprocedure('public.record_video_creation(text,text,text,boolean,uuid,uuid)'))
    ) > 0,
    false
  ),
  'rg6_rejects_demo', coalesce(
    position(
      'demo generations must not use record_generation'
      in pg_get_functiondef(to_regprocedure('public.record_generation(text,text,text,boolean,uuid,uuid)'))
    ) > 0,
    false
  ),
  'rg6_blocks_viewer', coalesce(
    position(
      'org role cannot generate'
      in pg_get_functiondef(to_regprocedure('public.record_generation(text,text,text,boolean,uuid,uuid)'))
    ) > 0,
    false
  ),
  'img6_blocks_viewer', coalesce(
    position(
      'org role cannot generate'
      in pg_get_functiondef(to_regprocedure('public.record_image_creation(text,text,text,boolean,uuid,uuid)'))
    ) > 0,
    false
  ),
  'vid6_blocks_viewer', coalesce(
    position(
      'org role cannot generate'
      in pg_get_functiondef(to_regprocedure('public.record_video_creation(text,text,text,boolean,uuid,uuid)'))
    ) > 0,
    false
  ),
  'rg6_checks_establishment', coalesce(
    position(
      'establishment not in organization'
      in pg_get_functiondef(to_regprocedure('public.record_generation(text,text,text,boolean,uuid,uuid)'))
    ) > 0,
    false
  ),
  'img6_rejects_demo', coalesce(
    position(
      'demo generations must not use record_image_creation'
      in pg_get_functiondef(to_regprocedure('public.record_image_creation(text,text,text,boolean,uuid,uuid)'))
    ) > 0,
    false
  ),
  'vid6_rejects_demo', coalesce(
    position(
      'demo generations must not use record_video_creation'
      in pg_get_functiondef(to_regprocedure('public.record_video_creation(text,text,text,boolean,uuid,uuid)'))
    ) > 0,
    false
  ),
  -- Kept for compatibility with older readers. After the 6-arg migration this is
  -- the 5-arg → 6-arg → billing chain, not a direct 5-arg billing call.
  'rg5_calls_billing', coalesce(
    position(
      'record_generation(p_tool, p_title, p_content, p_demo, p_establishment_id, null)'
      in pg_get_functiondef(to_regprocedure('public.record_generation(text,text,text,boolean,uuid)'))
    ) > 0
    and position(
      'org_billing_for_user(uid, p_organization_id)'
      in pg_get_functiondef(to_regprocedure('public.record_generation(text,text,text,boolean,uuid,uuid)'))
    ) > 0,
    false
  ),
  'execute', jsonb_build_object(
    'auth_can_billing_1arg', coalesce(
      has_function_privilege('authenticated', to_regprocedure('public.org_billing_for_user(uuid)'), 'EXECUTE'),
      false
    ),
    'service_role_billing_1arg', coalesce(
      has_function_privilege('service_role', to_regprocedure('public.org_billing_for_user(uuid)'), 'EXECUTE'),
      false
    ),
    'auth_can_suspend', coalesce(
      has_function_privilege('authenticated', to_regprocedure('public.org_set_suspended(uuid,boolean)'), 'EXECUTE'),
      false
    ),
    'service_can_suspend', coalesce(
      has_function_privilege('service_role', to_regprocedure('public.org_set_suspended(uuid,boolean)'), 'EXECUTE'),
      false
    ),
    'auth_can_rg4', coalesce(
      has_function_privilege('authenticated', to_regprocedure('public.record_generation(text,text,text,boolean)'), 'EXECUTE'),
      false
    ),
    'auth_can_rg6', coalesce(
      has_function_privilege('authenticated', to_regprocedure('public.record_generation(text,text,text,boolean,uuid,uuid)'), 'EXECUTE'),
      false
    ),
    'anon_can_rg6', coalesce(
      has_function_privilege('anon', to_regprocedure('public.record_generation(text,text,text,boolean,uuid,uuid)'), 'EXECUTE'),
      false
    )
  ),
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
    'preview_5arg_still_callable', to_regprocedure('public.record_generation(text,text,text,boolean,uuid)') is not null,
    'flagged_6arg_present', to_regprocedure('public.record_generation(text,text,text,boolean,uuid,uuid)') is not null,
    'historical_4arg_kept', to_regprocedure('public.record_generation(text,text,text,boolean)') is not null,
    'admin_rpc_unchanged', to_regprocedure('public.record_admin_generation(text,text,text,boolean)') is not null
  )
)) as postcheck;
