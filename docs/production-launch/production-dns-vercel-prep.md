# DNS Prep — commercia-ai.com → Vercel (DO NOT APPLY YET)

**Registrar NS:** `dns1.registrar-servers.com` / `dns2.registrar-servers.com` (Namecheap)  
**Re-audit:** 2026-12-16 22:20 — apex SOA-only ; www NXDOMAIN ; MX=5 ; DKIM OK ; Vercel domains = 0 — **no DNS writes performed**

| Record | Value | Action |
| --- | --- | --- |
| Apex A/AAAA | **none** (SOA only — host does not resolve) | **ADD** after Vercel Add Domain |
| www | **NXDOMAIN** | **ADD** CNAME |
| MX | `eforward1..5.registrar-servers.com` (prio 10/15/20) | **PRESERVE — do not delete/replace** |
| TXT SPF | `v=spf1 include:spf.efwd.registrar-servers.com ~all` | **PRESERVE — do not replace wholesale** |
| Resend DKIM | `resend._domainkey` TXT (RSA key present — verified live) | **PRESERVE** |
| Resend send SPF | CNAME `rsend` → `rsend-euw1.forge.rmta.net` | **PRESERVE** |
| Resend send | CNAME `send` → `send.forge.rmta.net` | **PRESERVE** |
| Resend receiving MX | **OFF** in Resend UI | **Do not enable / do not add Resend MX** |

## Vercel project today

- Only `commercia-ai-one.vercel.app` (Production)
- `commercia-ai.com` **not** attached (`vercel domains ls` = **0** custom under team)

## Safe apply sequence (human — exact order)

1. Vercel → Project **commercia-ai** → Domains → **Add** `commercia-ai.com` (+ `www` if desired).
2. Copy the **exact** A / ALIAS / CNAME values Vercel shows (do not invent IPs).
3. Namecheap → Advanced DNS:
   - **ADD ONLY** apex record(s) Vercel requires.
   - **ADD** `www` CNAME → value shown by Vercel (often `cname.vercel-dns.com`).
   - **DO NOT TOUCH** MX `eforward*`.
   - **DO NOT REPLACE** SPF TXT (keep `include:spf.efwd.registrar-servers.com`).
   - **DO NOT TOUCH** `resend._domainkey`, `rsend`, `send`.
4. Wait Vercel domain status = **Valid**.
5. Then Auth Phase B (`scripts/prod-auth-url-settings.mjs`).

## GO criteria before DNS apply

- [ ] Human explicit order to edit Namecheap / Vercel Domains
- [ ] Screenshot of Vercel recommended records saved
- [ ] Confirmation MX/SPF/Resend rows will remain untouched

## Rollback DNS

- Remove only the **new** Vercel A/CNAME rows.
- MX/SPF/Resend rows should never have been changed.
