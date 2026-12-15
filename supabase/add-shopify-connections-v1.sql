-- =============================================================================
-- SHOPIFY CONNECTIONS — OPTIONAL Preview migration
-- =============================================================================
-- Owner authorized Preview apply when Preview service-role / Dashboard is used
-- (MISSION FINALE). NEVER apply via .env.local if it points at Production.
-- Preview ONLY: livffvwtlwlyrfqetbwz — NEVER Production.
-- Apply helper: node scripts/apply-preview-sql.mjs --dry-run
--
-- What it creates:
--   public.shopify_connections — one row per org+shop (active), ciphertext token only
--   unique partial index on (organization_id, shop_domain) WHERE revoked_at IS NULL
--   RLS ENABLED + FORCED; no grants to anon/authenticated (service role only)
--
-- Prerequisites: add-organizations-v1.sql already applied (organizations table).
-- Rollback Preview: drop table if exists public.shopify_connections;
-- Stores encrypted Shopify access tokens (ciphertext only). No plaintext.
-- =============================================================================

create table if not exists public.shopify_connections (
  id uuid primary key default extensions.gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  shop_domain text not null check (shop_domain ~ '^[a-z0-9][a-z0-9-]*\.myshopify\.com$'),
  access_token_ciphertext text not null,
  scope text not null default '',
  connected_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revoked_at timestamptz
);

create unique index if not exists shopify_connections_org_shop_uidx
  on public.shopify_connections (organization_id, shop_domain)
  where revoked_at is null;

alter table public.shopify_connections enable row level security;
alter table public.shopify_connections force row level security;

revoke all on table public.shopify_connections from public, anon, authenticated;
grant select, insert, update, delete on table public.shopify_connections to service_role;
-- Writes via service role only. No SELECT grant to authenticated (tokens never leave server).

-- Rollback Preview:
-- drop table if exists public.shopify_connections;
