# Audit complet Production — Commercia AI

**Date :** 2026-12-16 22:20 (Europe/Paris)  
**Branche :** `prep/production-launch-prep`  
**Projet Supabase Prod :** `syptbvgoahwbhxqotmdr`  
**Projet Preview :** `livffvwtlwlyrfqetbwz`  
**Limites respectées :** aucune migration Prod · aucun deploy · aucun DNS/SMTP write · aucun Stripe Live · aucun secret affiché · pas de nouvel essai de transfert secret

## Verdict exécutif

| Question | Réponse |
| --- | --- |
| Soft-launch commercial / cutover DNS | **NO-GO** |
| Appliquer SQL Production Wave A maintenant | **NO-GO** (attendre GO humain explicite) |
| Backup logique local | **GO** |
| `SUPABASE_SERVICE_ROLE_KEY` Vercel Production | **GO** (présent, Secret, ~22:11) |
| Code gates (auth, Stripe fail-closed, quotas 5-arg, preview ops) | **GO** |
| Unit tests | **GO** — 309/309 pass |
| Stripe Live / paiements réels | **NO-GO** |
| SMTP custom / Auth recovery | **NO-GO** (SMTP OFF ; flag recovery unset = correct) |
| DNS apex + domaines Vercel | **NO-GO** |

---

## 1. Preuves sauvegarde (hors Git)

| Artefact | Preuve |
| --- | --- |
| Répertoire | `%USERPROFILE%\.commercia-local-backups\` (hors repo) |
| Dump | `prod-syptbvgoahwbhxqotmdr-20261216-215114.dump` · **365667** o |
| Manifest | `go=true` · mode Direct · TOC OK |
| Schema | 260479 o |
| List TOC | 508 lignes · subscriptions / stripe_events / creations / profiles |
| Restore isolé | EXIT 0 · counts **16 / 6 / 26 / 16** |
| Git | hors arbre ; `*.dump` gitignored |

Plan Free : toujours **sans** scheduled backups / PITR natifs.

---

## 2. SERVICE_ROLE Production

| Check | Résultat |
| --- | --- |
| `npx vercel env ls production` | `SUPABASE_SERVICE_ROLE_KEY` **PRESENT** · type Secret · Production · ~2 min (audit) |
| Status local | `service-role-transfer-status.json` · `phase=added_ok` · `vercel_add_exit=0` · `present_after=true` |
| Valeur | **jamais lue / jamais affichée** dans cet audit |
| Deploy | **non lancé** (gel reste ON) |

Gate env SERVICE_ROLE **levée**. Variable effective au **prochain** deploy autorisé seulement.  
**Wave A package (22:25) :** `production-wave-a-execution-checklist.md` — READY, SQL **non exécuté**. Deploy Prod actif (~8h) précède l’ajout SERVICE_ROLE → pas d’accès runtime tant que pas de redeploy.

---

## 3. Migrations Production — ordre & compat

### Ordre canonique (identique Preview 10/10)

| # | Fichier | Vague | Prod aujourd’hui |
| --- | --- | --- | --- |
| 0 | `add-stripe-billing.sql` | — | **SKIP** (déjà présent) |
| 1 | `add-stripe-payment-grace.sql` | A | **ABSENT** → APPLY |
| 2 | `harden-stripe-grace-entitlements.sql` | A | APPLY |
| 3 | `harden-stripe-paused-entitlements-v1.sql` | A | APPLY |
| 4 | `sync-plan-access-v2.sql` (+ option `…-lowlock.sql` pour CHECK) | A | APPLY |
| 5 | `add-image-creation-rpc.sql` | A | APPLY |
| 6 | `add-marketing-calendar.sql` | B | APPLY |
| 7 | `add-api-request-guards.sql` | B | APPLY |
| 8 | `add-organizations-v1.sql` | C | APPLY |
| 9 | `add-org-shared-quotas-compat-v1.sql` **recommandé** (vs DROP 4-arg) | C | APPLY |
| 10 | `fix-org-service-role-grants-v1.sql` | C | APPLY |
| 11 | `add-org-primary-unique-v1.sql` | C | OPTIONNEL (dupes=0) |

**Différés :** Shopify SQL, video storage, scripts Preview.

**Fichiers verify :** `verify-prod-pre-migration-readonly.sql` · `verify-prod-post-steps-readonly.sql` · `verify-prod-wave-a4-a9-compat-readonly.sql` — tous présents.

### Schéma Prod (dernier audit readonly live)

Billing de base seulement (`subscriptions` 8 cols, **pas** de grace). Gaps = étapes **1→10**.  
*Non rejoué SQL Editor dans cette passe agent (humain absent) — s’appuie sur audit dossier 2026-12-16.*

### Compat / interruption

| Risque | Mitigation documentée |
| --- | --- |
| #4 CHECK lock | `sync-plan-access-v2-lowlock.sql` puis reste de #4 |
| #9 casse clients 4-arg | Prefer **compat** wrappers ; app envoie déjà `p_establishment_id` |
| Free sans PITR | Dump local GO avant Wave A |
| Interruption mid-wave | Stop + `verify-prod-post-steps` ; restore dump / rejouer OR REPLACE |

### Rollback

Voir `production-rollback-plan.md` + dossier §6 :

1. App : promote last-good Vercel deployment  
2. SQL : restore dump / projet neuf / rejouer anciennes fonctions  
3. Stripe : fail-closed / unset Live  
4. Auth : garder `AUTH_RECOVERY_SENDS_ENABLED` unset  

**Ne pas démarrer Wave A sans GO humain explicite.**

---

## 4. Fonctionnalités réellement opérationnelles

### Aujourd’hui en Production (schéma billing-only + app gelée)

| Surface | État probable |
| --- | --- |
| Auth login / register (Supabase) | Opérationnel Phase A sur `commercia-ai-one.vercel.app` |
| Génération texte Free | Partiel (RPC `record_generation` 4-arg legacy) |
| Images / PLV / calendrier tables | **Non** (SQL manquant) |
| Grace past_due / expire cron | **Non** (SQL #1 absent ; cron secret présent mais RPC absente) |
| Rate limit / idempotency SQL | **Non** (#7 absent) — policies code prêtes |
| Orgs / shared quotas | **Non** (#8–10) |
| Shopify / Video live | **OFF** (flags) — UI « Bientôt » |
| Checkout Stripe | Client fail-closed selon mode ; Live **non** |

### Preview (référence)

SQL rehearsal **10/10** · audits Stripe TEST HTTP · gates media — **READY** comme référence, pas comme Prod.

---

## 5. Routes API, quotas, abonnements, protections (code)

**55** `app/api/**/route.ts` auditées (code-level). Points durs :

| Domaine | Preuve code |
| --- | --- |
| Quotas | Toujours `p_establishment_id` nommé ; `lib/org/rpc-contract.test.ts` |
| Org gate | `gateOrgGeneration` / `withBusinessOrg` |
| Stripe | `readStripeMode` fail-closed ; `rejectLivemodeMismatch` ; Preview refuse `sk_live_` |
| Grace entitlements | `lib/billing/entitlements.ts` (dépend SQL grace) |
| Cron | Bearer `CRON_SECRET` timing-safe ≥16 |
| Preview ops | **404** hors Preview |
| Flags | `VIDEO_LIVE_ENABLED` · `SHOPIFY_LIVE_WRITE` / publish off |
| Admin | dual allowlist env + `profiles.role` |

Unit tests : **309 pass / 0 fail** (`npm test`, 2026-12-16 22:20).

---

## 6. Stripe TEST — préparation (aucun paiement)

| Item | Statut |
| --- | --- |
| `STRIPE_MODE` Prod | présent (garder **test**) |
| `STRIPE_SECRET_KEY` Prod | présent (Secret) — ne pas basculer Live |
| Price Live / webhook Live | **absents** — correct jusqu’au gate Live |
| Scripts Preview | `tmp-stripe-audit-http.mjs`, `verify-preview-stripe-build.mjs`, cross-user, grace prep |
| Checklist Live | `production-stripe-live-checklist.md` — **NEEDS HUMAN** · ne pas activer |

**Plan de tests TEST (quand Preview/deploy autorisé, sans charge Live) :**

1. `verify-preview-stripe-build.mjs` → `secretKind=sk_test`  
2. HTTP audit checkout/portal/webhook signature (Preview)  
3. Cross-user : second checkout → portal/409  
4. Grace SQL Preview only  
5. **Interdit :** `sk_live_`, charges réelles, webhook Live

---

## 7. SMTP / DNS — validations sans modification

| Check | Résultat 22:20 | Action |
| --- | --- | --- |
| Custom SMTP Supabase | OFF (prep only) | **Ne pas activer** |
| Resend domain / DKIM | DKIM TXT présent | Préserver |
| `MAIL_FROM` / `RESEND_API_KEY` Prod | présents (noms) | OK pour app mail post-SMTP |
| `AUTH_RECOVERY_SENDS_ENABLED` | unset | **Correct** jusqu’à probe |
| Apex `commercia-ai.com` | SOA only (pas A/AAAA) | **Ne pas écrire** |
| `www` | NXDOMAIN | **Ne pas écrire** |
| MX eforward 1–5 | 5 records | **Préserver** |
| Vercel custom domains | **0** | Add Domain = humain |

Docs : `production-auth-smtp-prep.md` · `production-dns-vercel-prep.md`.

---

## 8. Derniers blocages avant lancement

### Bloquants hard (ordre)

| # | Blocage | Statut | Owner |
| --- | --- | --- | --- |
| 1 | Dump + restore | **GO** | — |
| 2 | SERVICE_ROLE Prod | **GO** | — |
| 3 | GO humain Wave A SQL | **NO-GO** | Humain |
| 4 | Gel Vercel / deploy | **ON** | Humain |
| 5 | SMTP ON + probe mail | **OFF** | Humain |
| 6 | DNS apex + Vercel domain | **NO-GO** | Humain |
| 7 | Auth Phase B + recovery flag | **NO-GO** | Humain |
| 8 | Stripe Live catalog/webhook | **NO-GO** | Humain |
| 9 | Legal counsel sign-off | **NO-GO** | Humain |
| 10 | Merge `main` | **NO-GO** | Humain |

### Score gates (12)

| # | Gate | Score |
| --- | --- | --- |
| 1–7 | Audit / dossier / Preview / tests / dump tools / dump / | **1.0** |
| 8 | SERVICE_ROLE Production | **1.0** (levé 22:11) |
| 9 | Auth Phase A | **1.0** |
| 10 | SMTP préparé | **0.5** |
| 11 | DNS audité | **0.5** |
| 12 | Mitigations #4/#9 | **1.0** |
| | **Total** | **11.0 / 12 ≈ 92 %** |

Restant ~8 % = SMTP enable + DNS apply (hors score SQL/deploy/Live).

---

## 9. Prochaines actions (ordonnées)

1. **Humain :** ordonner explicitement « apply Wave A Production » (ou refuser).  
2. Avant Wave A : rejouer `verify-prod-pre-migration-readonly.sql` (badge projet Prod).  
3. Appliquer #1→#5 avec checkpoints `verify-prod-post-steps` ; préférer lowlock+#9 compat.  
4. Vague B/C selon GO.  
5. Seulement après SQL+review : lever gel → deploy (prend SERVICE_ROLE).  
6. DNS → SMTP → Phase B Auth → recovery flag **dernier**.  
7. Stripe Live = gate séparé.  
8. Legal = gate séparé.

---

## 10. Erreurs / dettes restantes (non bloquantes code)

| Item | Note |
| --- | --- |
| `npm warn Unknown env config "devdir"` | Bruit Cursor ; GUI SERVICE_ROLE corrigée (ProcessStartInfo) |
| Free plan backups | Dump local OK ; pas de PITR |
| Rollback SQL Free | Restore dump / projet neuf — pas de snapshot Dashboard |
| Legal placeholders | Routes existent, textes brouillon |
| Post-deploy tests | Checklist prête ; **NOT RUN** sur Prod cutover |

---

## Documents mis à jour dans cette passe

- `production-full-audit-2026-12-16.md` (ce fichier)  
- `production-blockers-status.md`  
- `production-readiness-master.md`  
- `production-env-checklist.md`  
- `production-auth-smtp-prep.md`  
- `production-migration-execution-dossier.md` (verdict)  
- `production-service-role-transfer.md` (état)
