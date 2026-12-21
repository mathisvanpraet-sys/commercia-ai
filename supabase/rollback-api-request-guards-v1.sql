-- Preview rollback of supabase/add-api-request-guards.sql (Wave B authenticated).
-- Target: livffvwtlwlyrfqetbwz (commercia-ai-preview) only.
-- NEVER apply on Production (syptbvgoahwbhxqotmdr).
-- DO NOT APPLY without explicit human GO.
--
-- Apply order for rollback:
--   1) If supabase/add-ip-rate-windows-v1.sql was applied, run
--      supabase/rollback-ip-rate-windows-v1.sql first.
--   2) Then run this file.
--
-- This rollback drops ONLY Wave B guard tables and functions.
-- It does NOT drop Wave A objects (record_generation, usage_months, subscriptions).
-- It does NOT drop Wave C objects (organizations, invitations, establishments).
-- It does NOT delete creations, profiles, or invitation rows.
-- Guard tables hold only ephemeral counters / locks / idempotency keys.

begin;

drop function if exists public.purge_expired_api_request_guards(integer);
drop function if exists public.record_cost_event(text);
drop function if exists public.count_cost_events(text, integer);
drop function if exists public.fail_idempotent_operation(text);
drop function if exists public.complete_idempotent_operation(text, integer, jsonb);
drop function if exists public.begin_idempotent_operation(text, text, integer);
drop function if exists public.release_operation_lock(text);
drop function if exists public.acquire_operation_lock(text, integer);
drop function if exists public.claim_rate_limit(text, integer, integer);
drop function if exists public.api_guard_cost_window_seconds(text);
drop function if exists public.api_guard_rate_policy(text);

drop table if exists public.api_cost_events;
drop table if exists public.api_idempotency_keys;
drop table if exists public.api_operation_locks;
drop table if exists public.api_rate_windows;

commit;
