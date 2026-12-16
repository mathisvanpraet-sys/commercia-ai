# Vercel Production — environment checklist

**Rule:** never paste secret values into chat, Git, or these docs.  
**Observed (names only) via `vercel env ls` — Production currently has:**  
`OPENAI_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `STRIPE_SECRET_KEY`, `RESEND_API_KEY`, `ADMIN_USER_IDS`.

Preview has additional vars (CRON, service_role, Stripe prices/webhook/mode, SITE_URL, MAIL_FROM, AUTH_RECOVERY…).

## Inventory (application code)

| Name | Utility | Env | Required Prod? | Risk if missing | Source |
| --- | --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser/server public Supabase host | Prod+Preview | **Yes** | Auth/client fail | Supabase Prod project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public anon key (RLS) | Prod+Preview | **Yes** | Auth/client fail | Same |
| `SUPABASE_URL` | Admin client host (must match public) | Prod | **Yes** | Admin fail-closed / mismatch | Same host as public Prod |
| `SUPABASE_SERVICE_ROLE_KEY` | Billing webhook, images storage, org bootstrap | Prod | **Yes** | Checkout/webhook/images 503 | Supabase service_role (never public) |
| `NEXT_PUBLIC_SITE_URL` | Canonical origin (auth/billing/SEO) | Prod | **Yes** | Wrong recovery/checkout redirects | `https://commercia-ai.com` |
| `OPENAI_API_KEY` | Text + images generation | Prod | **Yes** (for paid tools) | Generations fail | OpenAI dashboard |
| `CRON_SECRET` | Bearer for expire-graces + ops diagnostics (≥16) | Prod | **Yes** | Grace expiry cron fails; ops 401 | Generate strong secret |
| `STRIPE_SECRET_KEY` | Checkout/portal/webhook client | Prod | **Yes** for Live | Payments 503 | Stripe **Live** `sk_live_…` |
| `STRIPE_MODE` | `live` or `test` | Prod | **Yes** for Live | Mode/secret mismatch → null client | Set `live` only with Live keys |
| `STRIPE_WEBHOOK_SECRET` | `constructEvent` signature | Prod | **Yes** for Live | Webhooks rejected | Stripe Live endpoint `whsec_…` |
| `STRIPE_PRICE_PREMIUM` | Price map | Prod | **Yes** for Live | Webhook reject / checkout fail | Stripe Live Price IDs |
| `STRIPE_PRICE_PRO` | Price map | Prod | **Yes** for Live | Same | Same |
| `STRIPE_PRICE_BUSINESS` | Price map | Prod | **Yes** for Live | Same | Same |
| `RESEND_API_KEY` | App mail (invitations) | Prod | Recommended | Invites = UI link only | Resend |
| `MAIL_FROM` | From address (must be verified domain) | Prod | Recommended w/ Resend | `mailConfig()` null | Resend verified domain |
| `ADMIN_USER_IDS` | Admin allowlist UUIDs | Prod | Optional | No admin UI | Supabase Auth user ids |
| `AUTH_RECOVERY_SENDS_ENABLED` | Opt-in recovery emails | Prod | **Set only after Auth checklist** | Recovery 503 until set | Set `1` last |
| `VERCEL_ENV` | Platform-injected | Prod | Auto | — | Vercel |
| `SHOPIFY_*` / `VIDEO_*` | Integrations | Prod | **No** (keep off) | Accidental spend/write | Leave unset / ≠1 |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | Preview E2E only | Preview | No for Prod | — | Preview only |

## Production gaps (from live inventory)

| Variable | On Production today? |
| --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | **Missing** |
| `SUPABASE_URL` | **Missing** |
| `CRON_SECRET` | **Missing** |
| `STRIPE_WEBHOOK_SECRET` | **Missing** |
| `STRIPE_MODE` | **Missing** |
| `STRIPE_PRICE_*` | **Missing** |
| `NEXT_PUBLIC_SITE_URL` | **Missing** |
| `MAIL_FROM` | **Missing** |
| `AUTH_RECOVERY_SENDS_ENABLED` | **Missing** (correct until Auth ready) |

## Human checklist

- [ ] Add each **Missing** row scoped **Production only** (do not overwrite Preview TEST Stripe with Live).
- [ ] Confirm `STRIPE_SECRET_KEY` Production is `sk_live_` **or** leave payments disabled until Live ready.
- [ ] Confirm Preview still uses `sk_test_` only.
- [ ] Redeploy Production **only after** human launch approval (not now).
- [ ] Verify with `/api/ops/stripe-env` + `/api/ops/supabase-env` using CRON Bearer (kinds only).
