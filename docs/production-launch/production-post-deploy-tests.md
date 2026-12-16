# Post-deploy Production tests (human)

Run **after** Production deploy. Mark each `PASS` / `FAIL` / `SKIP`.  
No OpenAI spend beyond intentional soft-launch probes; no Stripe Live charge until ready.

## A. Public / SEO

| # | Check | Expected |
| --- | --- | --- |
| A1 | `https://commercia-ai.com` | 200, brand visible |
| A2 | HTTPS / certificate | Valid |
| A3 | `/robots.txt` | Allows marketing; disallows private |
| A4 | `/sitemap.xml` | Lists public routes |
| A5 | OG image | `/opengraph-image` loads |
| A6 | Mobile viewport | Landing + tarifs usable |

## B. Auth journey

| # | Check | Expected |
| --- | --- | --- |
| B1 | Inscription | confirmationRequired; email arrives |
| B2 | Click confirm | Lands recuperation → connexion confirme |
| B3 | Login | Session + dashboard |
| B4 | Logout | Session cleared |
| B5 | Forgot (flag OFF) | 503 recovery_send_blocked |
| B6 | Forgot (flag ON, after SMTP) | Mail + recovery session + reset |
| B7 | Reset without session | 401 |

## C. Product

| # | Check | Expected |
| --- | --- | --- |
| C1 | Instagram Free | Generation within Free text quota |
| C2 | Image Free | 403 before provider |
| C3 | Image Premium | Works if quota; debit on success path |
| C4 | PLV background | No image debit; save debit when applicable |
| C5 | Quotas UI | Matches server |
| C6 | Shopify / Video UI | « Bientôt » / non-operational |

## D. Billing (Live only when configured)

| # | Check | Expected |
| --- | --- | --- |
| D1 | Checkout | Stripe Checkout Live URL |
| D2 | Webhook | Signature OK; plan updates |
| D3 | Portal | Customer Portal URL |
| D4 | Cancel | Free after delete event |
| D5 | payment_failed | Grace then Free after cron |
| D6 | Duplicate event | Idempotent |

## E. Security smoke

| # | Check | Expected |
| --- | --- | --- |
| E1 | `/api/ops/preview-*` | 404 on Production |
| E2 | `/api/ops/stripe-env` without Bearer | 401 |
| E3 | Unauth `/api/media/image` | 401 |
| E4 | Cross-user creation access | Denied |

## F. UX blockers to watch

- Confirmation email delayed → clear resend UX
- Legal drafts still showing “brouillon” → block marketing claim
- Missing MAIL_FROM → invites only via copied link
- SITE_URL unset → odd redirect hosts
- Cron missing → grace never expires

## Sign-off

| Role | Name | Date | Result |
| --- | --- | --- | --- |
| Owner | | | |
| Tech | | | |
