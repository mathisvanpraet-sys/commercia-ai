# Preview rollback strategy — org suspension, billing, 4-arg wrapper

Preview only: `livffvwtlwlyrfqetbwz`. Never Production. Human GO required before any apply or rollback.

This document describes what is reversible. It does not authorize a remote SQL write.

## Apply order

0. `fix-preview-record-generation-4arg-org-billing-v1.sql` — priority security wrap
1. `add-org-suspension-v1.sql` — add `suspended_at`
2. `add-org-suspension-apply-v1.sql` — create `org_set_suspended`
3. `add-org-active-billing-v1.sql` — 2-arg billing + 6-arg record RPCs

Keep `ORG_ACTIVE_BILLING_RPC` unset until step 3 is verified.

## Rollback order (reverse)

1. Unset `ORG_ACTIVE_BILLING_RPC`
2. `rollback-org-active-billing-v1.sql`
3. `rollback-org-suspension-apply-v1.sql`
4. `rollback-org-suspension-v1.sql` only if every `suspended_at` is null
5. `rollback-preview-record-generation-4arg-v1.sql` only if a human explicitly wants the previous insecure 4-arg body

## What each rollback restores

| Step | Restores previous Preview state? | Data loss |
|---|---|---|
| 4-arg wrap | Yes, body md5 `971d9020fac74efe6d35b8c0f9090321` captured 2026-12-19 | None. Reopens org billing bypass |
| Billing | Yes, Wave 7 `LIMIT 1` + 5-arg plpgsql bodies from the applied Preview proposal | None. Multi-org selection returns to arbitrary `LIMIT 1` |
| `org_set_suspended` | Yes, function dropped | None |
| `suspended_at` | Yes, only if no organization is suspended | Dropping the column loses suspension flags if any were set; script refuses in that case |

## What is not a complete restore

- Leaving `suspended_at` in place after billing rollback is safe, but it is not the 2026-12-19 schema.
- Restoring the 4-arg personal body is a complete functional restore of that overload and a security regression.
- Billing rollback does not rewrite usage counters or creations already stored.

## Historical signatures kept

- `record_generation(text,text,text,boolean)` is never dropped
- 5-arg record RPCs are never dropped
- `record_admin_generation(text,text,text,boolean)` is untouched
