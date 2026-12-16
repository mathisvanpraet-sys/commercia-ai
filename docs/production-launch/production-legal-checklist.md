# Legal & commercial — human validation checklist

**Status:** `NEEDS HUMAN APPROVAL`  
Pages exist but are **drafts / placeholders**. Do not treat as published counsel-approved legal text.

| Document | Route | Current state | Missing for launch |
| --- | --- | --- | --- |
| Mentions légales | `/mentions-legales` | Placeholders `[raison sociale]`, `[SIRET]`, etc. | Legal entity, address, SIRET, publication director, support email, hoster addresses |
| CGU / Conditions | `/conditions` | Explicit draft; liability/jurisdiction TBD | Counsel review; refund/termination clarity; age 18+ already sketched |
| Confidentialité | `/confidentialite` | RGPD draft | Legal bases, retention, processors list, DPO/contact |
| Cookies | `/cookies` | Technical-only draft | Confirm no analytics; consent banner policy if trackers added |
| Remboursement | (inside conditions / Stripe) | Partial (grace, cancel via portal) | Explicit refund policy if any beyond Stripe cancel |
| Abonnements | `/tarifs` + conditions | Quotas described | Align prices TTC/HT with Stripe Live |
| Résiliation | Conditions + Portal | Via Stripe Customer Portal | Confirm wording matches Portal |
| Contact | `/contact` | Form + mentions pointer | Real support email in mentions |

## Human actions

- [ ] Replace all `[…]` placeholders
- [ ] Counsel review FR commercial SaaS / RGPD
- [ ] Confirm robots: legal pages currently `index: false` — decide public indexing
- [ ] Do not claim “validated legal” in marketing until signed off

## Non-action for agent

No publishing of final legal text without human content.
