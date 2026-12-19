-- Rollback of add-org-suspension-apply-v1.sql only.
-- Preview only. NEVER Production. DO NOT APPLY without explicit human GO.
-- Drops the additive helper. Does not drop suspended_at. Does not delete rows.
-- Column rollback, if required: supabase/rollback-org-suspension-v1.sql
-- after billing rollback, and only when no organization is suspended.

drop function if exists public.org_set_suspended(uuid, boolean);
