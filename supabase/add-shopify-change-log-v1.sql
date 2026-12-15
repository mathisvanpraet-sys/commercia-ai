-- =============================================================================
-- SHOPIFY CHANGE LOG — OPTIONAL Preview migration (non-destructive)
-- =============================================================================
-- Preview ONLY: livffvwtlwlyrfqetbwz — NEVER Production.
-- Append-only journal of preview/publish attempts (no tokens).
-- Prerequisites: organizations + shopify_connections.
-- =============================================================================

create table if not exists public.shopify_change_log (
  id uuid primary key default extensions.gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  shop_domain text not null,
  product_id text not null default '',
  action text not null check (action in ('preview', 'publish_blocked', 'publish_attempt', 'publish_ok', 'publish_error')),
  before_title text not null default '',
  after_title text not null default '',
  before_description text not null default '',
  after_description text not null default '',
  actor_user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  meta jsonb not null default '{}'::jsonb
);

create index if not exists shopify_change_log_org_created_idx
  on public.shopify_change_log (organization_id, created_at desc);

alter table public.shopify_change_log enable row level security;
alter table public.shopify_change_log force row level security;

revoke all on table public.shopify_change_log from public, anon, authenticated;
grant select, insert, update, delete on table public.shopify_change_log to service_role;
-- Service role only (Next.js admin client).

-- Rollback Preview:
-- drop table if exists public.shopify_change_log;
