# Vercel Production — environment checklist

**Rule:** never paste secret values into chat, Git, or these docs.  
**Observed (names only) via `vercel env ls production` — 2026-12-16 22:20:**

| Name | On Production? |
| --- | --- |
| `CRON_SECRET` | **yes** |
| `STRIPE_MODE` | **yes** (keep **test**) |
| `MAIL_FROM` | **yes** |
| `NEXT_PUBLIC_SITE_URL` | **yes** |
| `SUPABASE_URL` | **yes** |
| `RESEND_API_KEY` | **yes** |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **yes** |
| `NEXT_PUBLIC_SUPABASE_URL` | **yes** |
| `STRIPE_SECRET_KEY` | **yes** (must remain test / fail-closed until Live gate) |
| `ADMIN_USER_IDS` | **yes** |
| `OPENAI_API_KEY` | **yes** |
| `SUPABASE_SERVICE_ROLE_KEY` | **yes — GO** (Secret ; valeur jamais affichée) |
| `STRIPE_WEBHOOK_SECRET` | **no** (needed for Live only) |
| `STRIPE_PRICE_*` | **no** (Live only) |
| `AUTH_RECOVERY_SENDS_ENABLED` | **unset** (correct until SMTP+Auth probe) |

## Inventory (application code)

| Name | Utility | Env | Required Prod? | Risk if missing | Source |
| --- | --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser/server public Supabase host | Prod+Preview | **Yes** | Auth/client fail | Supabase Prod project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public anon key (RLS) | Prod+Preview | **Yes** | Auth/client fail | Same |
| `SUPABASE_URL` | Admin client host (must match public) | Prod | **Yes** | Admin fail-closed / mismatch | Same host as public Prod |
| `SUPABASE_SERVICE_ROLE_KEY` | Billing webhook, images storage, org bootstrap | Prod | **Yes** | Checkout/webhook/images/org 503 | Supabase service_role (never public) |
| `NEXT_PUBLIC_SITE_URL` | Canonical origin (auth/billing/SEO) | Prod | **Yes** | Wrong recovery/checkout redirects | vercel.app now; `https://commercia-ai.com` after DNS |
| `OPENAI_API_KEY` | Text + images generation | Prod | **Yes** (for paid tools) | Generations fail | OpenAI dashboard |
| `CRON_SECRET` | Bearer for expire-graces + ops diagnostics (≥16) | Prod | **Yes** | Grace expiry cron fails; ops 401 | Generate strong secret |
| `STRIPE_SECRET_KEY` | Checkout/portal/webhook client | Prod | **Yes** for Live | Payments 503 | Stripe **Live** `sk_live_…` only at Live gate |
| `STRIPE_MODE` | `live` or `test` | Prod | **Yes** | Mode/secret mismatch → null client | Keep `test` until Live gate |
| `STRIPE_WEBHOOK_SECRET` | `constructEvent` signature | Prod | **Yes** for Live | Webhooks rejected | Stripe Live endpoint `whsec_…` |
| `STRIPE_PRICE_PREMIUM` / `PRO` / `BUSINESS` | Price map | Prod | **Yes** for Live | Webhook reject / checkout fail | Stripe Live Price IDs |
| `RESEND_API_KEY` | App mail (invitations) | Prod | Recommended | Invites = UI link only | Resend |
| `MAIL_FROM` | From address (must be verified domain) | Prod | Recommended w/ Resend | `mailConfig()` null | Resend verified domain |
| `ADMIN_USER_IDS` | Admin allowlist UUIDs | Prod | Optional | No admin UI | Supabase Auth user ids |
| `AUTH_RECOVERY_SENDS_ENABLED` | Opt-in recovery emails | Prod | **Set only after Auth checklist** | Recovery 503 until set | Set `1` last |
| `SHOPIFY_*` / `VIDEO_*` | Integrations | Prod | **No** (keep off) | Accidental spend/write | Leave unset / ≠1 |

## Human checklist (remaining)

- [x] Add `SUPABASE_SERVICE_ROLE_KEY` scoped **Production only** (done 2026-12-16 ; no value logged).
- [ ] Confirm `STRIPE_MODE` stays `test` until Live gate.
- [ ] Add Live Stripe webhook/prices **only** when Live checklist approved.
- [ ] Redeploy Production **only after** human launch approval (not now — freeze). SERVICE_ROLE effective after that deploy.
- [ ] Set `AUTH_RECOVERY_SENDS_ENABLED=1` **last** after SMTP probe.
- [ ] Verify with `/api/ops/stripe-env` + `/api/ops/supabase-env` using CRON Bearer (kinds only) post-deploy.
