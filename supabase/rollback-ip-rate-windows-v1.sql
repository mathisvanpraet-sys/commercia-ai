-- Preview rollback of supabase/add-ip-rate-windows-v1.sql (Wave B IP guards).
-- Target: livffvwtlwlyrfqetbwz (commercia-ai-preview) only.
-- NEVER apply on Production (syptbvgoahwbhxqotmdr).
-- DO NOT APPLY without explicit human GO.
--
-- Apply this file BEFORE supabase/rollback-api-request-guards-v1.sql
-- when both Wave B files were applied.
--
-- Drops ONLY IP rate objects. Does NOT drop authenticated Wave B tables,
-- Wave A quota RPCs, or Wave C organization objects.
-- The IP table stores SHA-256 hashes and counters only. No business rows.

begin;

drop function if exists public.claim_ip_rate_limit(text, text);
drop function if exists public.api_ip_rate_policy(text);
drop table if exists public.api_ip_rate_windows;

commit;
