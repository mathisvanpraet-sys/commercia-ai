# Auth + SMTP Resend — Production prep (DO NOT APPLY SMTP YET)

**Project:** `syptbvgoahwbhxqotmdr`  
**Printer:** `node scripts/prod-auth-url-settings.mjs`

## Current observed state (2026-12-16 — live dashboard)

| Setting | Value |
| --- | --- |
| Site URL | `https://commercia-ai-one.vercel.app` |
| Redirect URLs (Total: 3) | Phase A **applied**: `…/auth/recuperation` · `…/auth/recuperation?**` · `…/**` — stripe-test removed |
| Custom SMTP | **OFF** (prep values ready; do not enable yet) — toggle confirmed `aria-checked=false` |
| `AUTH_RECOVERY_SENDS_ENABLED` Prod | unset (correct) |
| Resend domain | Verified (`commercia-ai.com`) |
| App `MAIL_FROM` | configured on Vercel Prod |
| `SUPABASE_SERVICE_ROLE_KEY` Vercel Prod | **PRESENT** (Secret, Production) — effective after next authorized deploy ; valeur non lue |

## Phase A — while DNS apex unresolved (safe)

1. Keep Site URL = `https://commercia-ai-one.vercel.app`
2. Redirect allowlist (add if missing):
   - `https://commercia-ai-one.vercel.app/auth/recuperation`
   - `https://commercia-ai-one.vercel.app/auth/recuperation?**`
   - `https://commercia-ai-one.vercel.app/**`
3. Remove Preview wildcards / localhost / stripe-test URLs from **Prod** if present.
4. Email provider: Confirm email = ON.
5. Templates: Confirm signup + Reset password contain `{{ .ConfirmationURL }}`.

## Custom SMTP (Resend) — prepared values

| Field | Value |
| --- | --- |
| Enable custom SMTP | ON (human toggle after review) |
| Host | `smtp.resend.com` |
| Port | `465` (SSL) |
| Username | `resend` |
| Password | Resend API key (paste only in Dashboard — never chat) |
| Sender email | `noreply@commercia-ai.com` |
| Sender name | `Commercia AI` |

**Templates (live 2026-12-16):** Confirm sign up / Reset password UI shows  
« Emails will be sent using the **default templates**. Set up custom SMTP to edit… »  
→ default Supabase templates include `{{ .ConfirmationURL }}` ; custom body edit **requires SMTP ON**.  
Snippet non-secret : `scripts/prod-supabase-resend-smtp.md.snippet.txt`.  
Resend DKIM/send CNAMEs re-verified present.

**Risk:** enabling SMTP switches Auth mail off Supabase default. Validate with a disposable inbox before any recovery flag.

## Phase B — after DNS + Vercel domain Valid

- Site URL → `https://commercia-ai.com`
- Add www + keep vercel.app redirects briefly (cutover)
- Then set `AUTH_RECOVERY_SENDS_ENABLED=1` on Vercel Production **last** (needs redeploy after freeze lift)

## Do not

- Run `apply-preview-auth-urls.mjs` against Prod.
- Enable recovery flag “to see if it works” before SMTP.
- Point Site URL at `commercia-ai.com` while apex NXDOMAIN/no A record.
