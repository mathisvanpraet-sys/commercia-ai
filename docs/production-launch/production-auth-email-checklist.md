# Auth + email — Production checklist

**Status:** `NEEDS HUMAN APPROVAL` / `BLOCKED` until SMTP + URLs verified.  
**No real emails from this agent.**

## AUTH_RECOVERY_SENDS_ENABLED (critical)

Code gate (`lib/auth/recovery-sends.ts`):

- Sends require `AUTH_RECOVERY_SENDS_ENABLED=1` or `true` in **all** environments, including Production.
- Production does **not** auto-enable (safe launch posture).
- Leave **unset** on Production until this entire checklist is green.

## Supabase Auth (Production project `syptbvgoahwbhxqotmdr`)

- [ ] **Site URL:** `https://commercia-ai.com`
- [ ] **Redirect URLs** allowlist includes:
  - `https://commercia-ai.com/auth/recuperation`
  - `https://commercia-ai.com/auth/recuperation?**` (if supported)
  - `https://www.commercia-ai.com/auth/recuperation` (if www used)
  - Do **not** copy Preview vercel.app wildcards into Prod
- [ ] **Confirm email:** ON
- [ ] **SMTP:** Resend (or provider) configured on **Prod** Auth — domain verified
- [ ] Templates: confirmation + recovery review (branding, French copy)
- [ ] Test with a disposable address **after** deploy + flag enable (human)

## Application behavior

| Flow | Mechanism | Notes |
| --- | --- | --- |
| Signup confirm | Supabase mailer → `/auth/recuperation?type=signup` | PKCE/token_hash OK |
| Password recovery | Implicit mailer client → `/auth/recuperation` | Needs flag=1 |
| Reset password | `/api/auth/reset` requires session | 401 if no user |
| Resend confirmation | `/api/auth/verification` | Rate limited |
| Org invites | Resend via `MAIL_FROM` + `RESEND_API_KEY` | Falls back to copy-link |
| Abuse | IP rate limits on forgot/login/register | Do not disable |

## Vercel Production env (Auth-related)

- [ ] `NEXT_PUBLIC_SITE_URL=https://commercia-ai.com`
- [ ] Prod Supabase URL/anon/service_role pair consistent
- [ ] `MAIL_FROM` + `RESEND_API_KEY` for invitations
- [ ] `AUTH_RECOVERY_SENDS_ENABLED=1` **last** (after SMTP/URLs proven)

## Do not

- Push `supabase/preview-auth.config.toml` to Production.
- Run `apply-preview-auth-urls.mjs` against Prod ref.
- Enable recovery flag “to see if it works” before SMTP.
