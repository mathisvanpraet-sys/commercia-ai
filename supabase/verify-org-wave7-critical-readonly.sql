-- =============================================================================
-- Wave 7 — diagnostic CRITIQUE en lecture seule (Preview ONLY)
-- Target: livffvwtlwlyrfqetbwz.supabase.co — NEVER Production
-- No INSERT / UPDATE / DELETE / DROP / CREATE
-- Une seule grille de synthèse + détails si besoin
-- =============================================================================

-- A) Synthèse booléenne (une ligne — tout doit être true)
select
  -- 1) record_image_creation 5 arguments présente
  to_regprocedure('public.record_image_creation(text, text, text, boolean, uuid)') is not null
    as record_image_5arg_ok,

  -- 2) ancienne surcharge 4 arguments absente
  to_regprocedure('public.record_image_creation(text, text, text, boolean)') is null
    as record_image_4arg_removed,

  -- même contrôle texte (cohérence PostgREST)
  to_regprocedure('public.record_generation(text, text, text, boolean, uuid)') is not null
    as record_generation_5arg_ok,
  to_regprocedure('public.record_generation(text, text, text, boolean)') is null
    as record_generation_4arg_removed,

  -- 3) EXECUTE : authenticated = true ; anon = false (via has_function_privilege)
  has_function_privilege(
    'authenticated',
    'public.record_image_creation(text, text, text, boolean, uuid)',
    'EXECUTE'
  ) as image_exec_authenticated,
  not has_function_privilege(
    'anon',
    'public.record_image_creation(text, text, text, boolean, uuid)',
    'EXECUTE'
  ) as image_exec_anon_denied,
  has_function_privilege(
    'authenticated',
    'public.record_generation(text, text, text, boolean, uuid)',
    'EXECUTE'
  ) as text_exec_authenticated,
  not has_function_privilege(
    'anon',
    'public.record_generation(text, text, text, boolean, uuid)',
    'EXECUTE'
  ) as text_exec_anon_denied,
  has_function_privilege(
    'authenticated',
    'public.org_billing_for_user(uuid)',
    'EXECUTE'
  ) as billing_exec_authenticated,

  -- 4) Viewer bloqué (message exact dans le corps SQL)
  (
    position(
      'org role cannot generate'
      in pg_get_functiondef('public.record_generation(text,text,text,boolean,uuid)'::regprocedure)
    ) > 0
  ) as blocks_viewer_text,
  (
    position(
      'org role cannot generate'
      in pg_get_functiondef('public.record_image_creation(text,text,text,boolean,uuid)'::regprocedure)
    ) > 0
  ) as blocks_viewer_image,
  (
    position(
      'owner'', ''admin'', ''editor'
      in pg_get_functiondef('public.record_generation(text,text,text,boolean,uuid)'::regprocedure)
    ) > 0
    or position(
      $$'owner', 'admin', 'editor'$$
      in pg_get_functiondef('public.record_generation(text,text,text,boolean,uuid)'::regprocedure)
    ) > 0
  ) as allows_only_owner_admin_editor,

  -- 5) Rattachement billing_user_id
  (
    position(
      'org_billing_for_user'
      in pg_get_functiondef('public.record_generation(text,text,text,boolean,uuid)'::regprocedure)
    ) > 0
  ) as text_uses_org_billing,
  (
    position(
      'billing_user_id'
      in pg_get_functiondef('public.record_generation(text,text,text,boolean,uuid)'::regprocedure)
    ) > 0
  ) as text_mentions_billing_user,
  (
    position(
      'org_billing_for_user'
      in pg_get_functiondef('public.record_image_creation(text,text,text,boolean,uuid)'::regprocedure)
    ) > 0
  ) as image_uses_org_billing,
  (
    position(
      'billing_user_id'
      in pg_get_functiondef('public.record_image_creation(text,text,text,boolean,uuid)'::regprocedure)
    ) > 0
  ) as image_mentions_billing_user,
  to_regprocedure('public.org_billing_for_user(uuid)') is not null as org_billing_fn_ok,

  -- 6) Protection concurrence (FOR UPDATE sur la ligne usage du billing)
  (
    position(
      'for update'
      in lower(pg_get_functiondef('public.record_generation(text,text,text,boolean,uuid)'::regprocedure))
    ) > 0
  ) as text_uses_for_update,
  (
    position(
      'for update'
      in lower(pg_get_functiondef('public.record_image_creation(text,text,text,boolean,uuid)'::regprocedure))
    ) > 0
  ) as image_uses_for_update;

-- B) Détail signatures (doit montrer UNE ligne 5-arg pour image/texte, pas de 4-arg)
select
  p.proname,
  pg_get_function_identity_arguments(p.oid) as identity_args,
  pg_get_function_arguments(p.oid) as full_args_with_defaults
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('record_generation', 'record_image_creation', 'org_billing_for_user')
order by p.proname, identity_args;

-- C) Matrice EXECUTE (authenticated true ; anon false ; public false ou via authenticated)
select
  p.proname,
  pg_get_function_identity_arguments(p.oid) as args,
  r.rolname as grantee,
  has_function_privilege(r.oid, p.oid, 'EXECUTE') as can_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
cross join (
  select oid, rolname from pg_roles where rolname in ('anon', 'authenticated', 'public')
) r
where n.nspname = 'public'
  and p.proname in ('record_generation', 'record_image_creation', 'org_billing_for_user')
order by p.proname, args, r.rolname;
