# DOSSIER FINAL — Migration Supabase Production

**Date audit live:** 2026-12-16  
**Branche:** `prep/production-launch-prep`  
**Projet Production:** `syptbvgoahwbhxqotmdr`  
**Projet Preview (référence validée):** `livffvwtlwlyrfqetbwz`  
**Statut de ce dossier:** préparation complète — **aucune migration appliquée**

## Verdict exécutif

| Question | Réponse |
| --- | --- |
| Dossier d’exécution utilisable ? | **OUI** |
| GO pour appliquer les SQL Production maintenant ? | **NO-GO** |
| GO pour déployer / lever le gel Vercel ? | **NO-GO** |
| GO Stripe LIVE / paiements réels ? | **NO-GO** |

**Pourquoi NO-GO migration maintenant :** dossier Wave A **READY** (`production-wave-a-execution-checklist.md`) mais **aucun ordre humain** « apply Production SQL Wave A » ; gel ON ; SMTP OFF ; DNS apex mort. Dump + SERVICE_ROLE env **GO** ; deploy actif (~8h) **sans** SERVICE_ROLE runtime jusqu’à redeploy futur.  
**Statut live :** blockers + full-audit + wave-a checklist.

---

## 1. Inventaire des 11 migrations + dépendances

Ordre canonique (identique à la répétition Preview 10/10) :

| # | Fichier | Dépend de | Produit | Appliquer Prod ? |
| --- | --- | --- | --- | --- |
| ~~0~~ | `add-stripe-billing.sql` | — | `subscriptions`, `stripe_events`, RPCs billing legacy | **SKIP — déjà présent** |
| 1 | `add-stripe-payment-grace.sql` | billing | col `stripe_grace_expires_at`, `expire_*`, remplace `mark_stripe_past_due` | **OUI** |
| 2 | `harden-stripe-grace-entitlements.sql` | #1 | `record_generation(4)` matérialise grace | **OUI** |
| 3 | `harden-stripe-paused-entitlements-v1.sql` | #1 (col grace) | `effective_subscription_plan` + audits | **OUI** |
| 4 | `sync-plan-access-v2.sql` | #1–3 recommandés | CHECK tools, `usage_media_months`, limits média, `effective_*` | **OUI** |
| 5 | `add-image-creation-rpc.sql` | #4 | `record_image_creation(4)` + bucket `creation-images` | **OUI** |
| 6 | `add-marketing-calendar.sql` | — (indépendant) | `marketing_calendars/campaigns/posts` | **OUI** |
| 7 | `add-api-request-guards.sql` | — | `api_*` + `claim_rate_limit` etc. | **OUI** |
| 8 | `add-organizations-v1.sql` | — (+ creations) | orgs / members / establishments… | **OUI** (gate Business) |
| 9 | `add-org-shared-quotas-v1.sql` | #5 + #8 | DROP 4-arg → RPCs 5-arg + `org_billing_for_user` | **OUI** (après #8) |
| 10 | `fix-org-service-role-grants-v1.sql` | #8 | GRANT service_role sur tables org | **OUI** |
| 11 | `add-org-primary-unique-v1.sql` | #8 + pré-check dupes = 0 | index unique primary | **OPTIONNEL** |

**Différés (ne pas appliquer dans cette vague) :**

| Fichier | Raison |
| --- | --- |
| `add-shopify-connections-v1.sql` / `add-shopify-change-log-v1.sql` | Feature gated « Bientôt » |
| `add-video-storage-v1.sql` | `VIDEO_LIVE_ENABLED` off |
| `create-image-rpc-preview.sql` / `PREVIEW-APPLY-*` / `apply-preview-sql.mjs` | Preview only |

**Dépendances critiques code ↔ SQL :**

| Surface app | Objet DB | Étape min. |
| --- | --- | --- |
| Webhook past_due + cron expire-graces | grace col + `expire_stripe_payment_graces` | 1 |
| Generate texte (post-org) | `record_generation(..., uuid)` | 9 |
| Images / PLV | `record_image_creation` + bucket | 5 (puis 9 pour 5-arg) |
| Rate / idempotency | `api_*` + `claim_rate_limit` | 7 |
| Preview IP limiter (not Production GO) | `api_ip_rate_windows` + `claim_ip_rate_limit` | after 7, Preview only |
| Org bootstrap admin | tables org + **SERVICE_ROLE env** + grants | 8–10 + Vercel |

---

## 2. État réel du schéma Production (readonly live)

**Méthode :** SQL Editor projet `syptbvgoahwbhxqotmdr` — `verify-prod-schema-readonly.sql` + requêtes d’appoint.  
**Rôle :** `postgres`. **Aucune écriture.**

| Objet | Présent ? | Implication |
| --- | --- | --- |
| `subscriptions` | **true** | Skip billing |
| `stripe_events` | **true** | Skip billing |
| Colonnes subscriptions | `user_id,plan,source,updated_at,stripe_customer_id,stripe_subscription_id,stripe_price_id,stripe_status` (**8 cols**) | Pas de grace |
| `stripe_grace_expires_at` | **false** | Appliquer #1 |
| `mark_stripe_past_due` | **true** mais `mentions_grace=false` | Version **legacy** `add-stripe-billing` — #1 la remplace |
| `expire_stripe_payment_graces()` | **false** | Appliquer #1 |
| `effective_subscription_plan` | **false** | Appliquer #3/#4 |
| `record_generation(4)` | **true** | Remplacé grace en #2 ; droppé en #9 |
| `record_generation(5)` / `record_image_*(5)` | **false** | #9 |
| `usage_media_months` | **false** | #4 |
| `image_plan_limit` | **false** | #4 |
| `tool_min_plan` | **true** | Baseline ; #4 OR REPLACE |
| `creations` + `creations_tool_check` | **true** | #4 DROP/ADD CHECK (lock) |
| `api_rate_windows` (+ locks/idempotency/cost) | **false** | #7 |
| `marketing_*` | **false** | #6 |
| `organizations` / members | **false** | #8 |
| `shopify_connections` | **false** | différé |
| bucket `creation-images` / `creation-videos` | **false** | #5 / différé |
| `establishments_one_primary_per_org` | **false** | #11 optionnel |

**Déjà présentes :** billing Stripe de base uniquement.  
**À appliquer :** étapes **1 → 10** (11 optionnel).  
**Preview contrast :** les 11 objets du plan sont présents après répétition (calendrier inclus).

---

## 3. Matrice SKIP vs APPLY

| Action | Fichiers |
| --- | --- |
| **SKIP** | `add-stripe-billing.sql` |
| **APPLY Wave A (billing/quotas)** | #1 → #5 |
| **APPLY Wave B (guards/calendar)** | #6 → #7 |
| **APPLY Wave C (orgs)** | #8 → #10 (+ #11 si GO) |
| **DEFER** | Shopify, video storage |
| **NEVER** | scripts Preview, `apply-preview-sql.mjs` pointé Prod |

---

## 4. Pré-migration — commandes exactes

### 4.1 Confirmer le projet (UI)

1. Ouvrir https://supabase.com/dashboard/project/syptbvgoahwbhxqotmdr/sql/new  
2. Vérifier badge projet = **Commercia AI** / ref `syptbvgoahwbhxqotmdr` (**pas** Preview `livffvwtlwlyrfqetbwz`).

### 4.2 Gate readonly

```text
Coller: supabase/verify-prod-pre-migration-readonly.sql
Run
```

| Critère | Attendu |
| --- | --- |
| `present_ok` | `true` |
| `absent_ok` | `true` |
| `subscriptions_col_count` | `8` |
| `mark_past_due_has_grace` | `false` |
| `current_role` | `postgres` |

**NO-GO si** `present_ok=false` (baseline cassée) **ou** `absent_ok=false` (migration partielle déjà jouée → reprendre depuis le premier `false` de `verify-prod-post-steps-readonly.sql`).

### 4.3 Backup (obligatoire avant Wave A)

Voir §6. **Ne pas démarrer #1 sans preuve de dump ou upgrade Pro.**

---

## 5. Vérifications après chaque migration

Fichier : `supabase/verify-prod-post-steps-readonly.sql`  
Après chaque fichier SQL : exécuter **uniquement** le `select … 'stepN_…'` correspondant (ou toute la section).

| Après | Checkpoint | Attendu (résumé) | STOP si |
| --- | --- | --- | --- |
| #1 | `step1_grace` | grace col + expire + `mark_past_due_has_grace=true` | une colonne false |
| #2 | `step2_harden_grace` | `record_generation` mentionne grace | false |
| #3 | `step3_paused` | `effective_plan` + `paused` | false |
| #4 | `step4_plan_access` | `usage_media_months` + limits + CHECK calendrier + RLS | false / erreur lock |
| #5 | `step5_image_rpc` | RPC image 4 + bucket privé | false |
| #6 | `step6_calendar` | 3 tables + RLS forced | false |
| #7 | `step7_api_guards` | 4 tables + claim_rate_limit | false |
| #8 | `step8_orgs` | 6 tables + `is_org_member` + cols creations | false |
| #9 | `step9_shared_quotas` | 5-arg **true**, 4-arg **removed** | 4-arg encore présent |
| #10 | `step10_grants` | service_role INSERT true | false |
| #11 pre | duplicates query | **0 rows** | toute ligne → ne pas créer l’index |
| #11 post | `step11_primary_unique` | index true | false |
| Fin | `final` | grace + media + api + orgs + 5-arg + bucket + grants | tout false restant |

Aussi : rejouer `supabase/verify-prod-schema-readonly.sql` en fin de vague.

---

## 6. Sauvegarde & restauration (plan Free)

### Constat live (Dashboard)

- Org : **Free Plan** (2 projects).  
- Database → Backups → Scheduled : **« Free Plan does not include project backups. »**  
- PITR : non inclus Free.  
- Restore to new project : Beta / nécessite upgrade.

### Stratégie adaptée Free (sans dépenser sans validation humaine)

**Option A — recommandée avant toute DDL Prod (sans upgrade) :**

1. Dashboard → Project Settings → Database → **Database password** / connection string URI (session mode).  
2. Sur machine opérateur (hors chat) :

```powershell
# Remplacer URI — NE PAS coller le mot de passe dans le chat / git
$env:PGPASSWORD = '<DB_PASSWORD>'
pg_dump "postgresql://postgres.<REF>@aws-0-<REGION>.pooler.supabase.com:5432/postgres" `
  --format=custom --file="commercia-prod-$(Get-Date -Format yyyyMMdd-HHmm).dump"
```

3. Preuve GO backup : fichier `.dump` non vide + `pg_restore --list fichier.dump | Select-Object -First 20`.  
4. Optionnel schéma-only :

```powershell
pg_dump ... --schema-only --file="commercia-prod-schema-$(Get-Date -Format yyyyMMdd).sql"
```

5. Export logique ciblé (SQL Editor, readonly) : counts `subscriptions`, `stripe_events`, `creations`, `profiles` — conserver les nombres dans le journal d’incident.

**Option B — upgrade Pro (décision humaine, coût) :**

1. Upgrade org → Pro.  
2. Attendre au moins **1 backup scheduled** visible OU activer PITR.  
3. Noter l’heure T0 avant Wave A.  
4. Restauration : Dashboard Backups → restore / PITR à T0.

**Restauration Free après incident :**

1. **Stop** : ne pas déployer une app qui dépend du nouveau schéma.  
2. Si dump dispo : restore sur **projet neuf** (évite corruption) puis cutover DNS/env — ou restore tables/fonctions ciblées depuis dump (ops avancé).  
3. Fonctions `CREATE OR REPLACE` : rejouer l’ancienne définition depuis dump/`add-stripe-billing.sql` pour rollback soft des seuls RPC.  
4. Tables `IF NOT EXISTS` : rollback = `DROP` contrôlé **uniquement** si vides / hors prod users — sinon restore dump.  
5. `#9` DROP 4-arg : rollback = recréer signatures 4-arg depuis `#2` / `#5` **avant** de redéployer un build qui les appelle.

**NO-GO backup :** démarrer #1 sans dump **et** sans Pro backup visible.

---

## 7. Risques de verrouillage & interruption service

| Étape | Opération lock | Impact service | Mitigation |
| --- | --- | --- | --- |
| #1 | `ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS` | Court AccessExclusive ; webhooks billing peuvent attendre | Fenêtre calme ; script court |
| #2–3 | `CREATE OR REPLACE FUNCTION` | Négligeable | — |
| **#4** | **`DROP CONSTRAINT` + `ADD CONSTRAINT` sur `creations`** | **Verrouille `creations`** ; inserts generate peuvent bloquer/échouer quelques secondes | Appliquer hors pic ; surveiller erreurs API generate |
| #4 | `CREATE TABLE usage_media_months` | Faible | — |
| #5 | OR REPLACE + storage bucket | Faible ; images restent down tant que bucket absent | Attendu pré-#5 |
| #6–7 | CREATE TABLE + indexes | Faible (tables nouvelles) | — |
| **#8** | `ALTER creations ADD COLUMN` org/establishment | Court lock `creations` | Fenêtre calme |
| #8 | CREATE INDEX non-CONCURRENTLY | Lock écritures table cible pendant build index | Tables nouvelles → OK ; index sur `creations` = attention |
| **#9** | **`DROP FUNCTION` 4-arg** | **Casse** tout client encore sur signature 4-arg | **STOP** : build Prod déployé doit déjà appeler 5-arg **ou** Wave C seulement après merge/deploy coordonné |
| #10 | GRANT | Aucun lock | — |
| #11 | `CREATE UNIQUE INDEX` | Lock writes `establishments` | Pré-check dupes ; peu de lignes au lancement |

**Interruption globale :** les migrations ne redémarrent pas PostgREST, mais un `DROP FUNCTION` ou un CHECK mid-flight peut provoquer des **5xx applicatifs** tant que l’étape n’est pas finie. Pas de maintenance mode automatique — opérer en fenêtre courte, une étape à la fois.

**Gel Vercel :** rester en place pendant toute la vague SQL. Ne pas déployer un build qui exige orgs/5-arg avant la fin de #9–10.

---

## 8. Ordre d’exécution détaillé + points d’arrêt

### Prérequis humains (avant T0)

| # | Gate | Critère GO |
| --- | --- | --- |
| P0 | Projet SQL = Production | ref `syptbvgoahwbhxqotmdr` |
| P1 | Backup | dump `.dump` OK **ou** Pro backup visible |
| P2 | `verify-prod-pre-migration-readonly.sql` | `present_ok` ∧ `absent_ok` |
| P3 | Gel Vercel | builds Production gelés / no promote |
| P4 | Stripe | `STRIPE_MODE=test` ; **pas** de Live |
| P5 | SERVICE_ROLE | **recommandé avant Wave C** ; obligatoire avant org bootstrap / webhook admin |

### Séquence

```text
T0  Backup preuve
T1  verify-prod-pre-migration-readonly.sql     → STOP si absent_ok/present_ok false
─── WAVE A ───────────────────────────────────
A1  add-stripe-payment-grace.sql               → step1 → STOP si fail
A2  harden-stripe-grace-entitlements.sql       → step2
A3  harden-stripe-paused-entitlements-v1.sql   → step3
A4a sync-plan-access-v2-lowlock.sql            → verify-prod-wave-a4-a9 (constraint)
A4b sync-plan-access-v2.sql (sans DROP/ADD CHECK) → step4
A5  add-image-creation-rpc.sql                 → step5
─── POINT D’ARRÊT A ── soft-launch possible sans orgs (texte+images si app match)
─── WAVE B ───────────────────────────────────
B1  add-marketing-calendar.sql                 → step6
B2  add-api-request-guards.sql                 → step7
─── POINT D’ARRÊT B ── calendar + guards OK
─── WAVE C (Business) ────────────────────────
C0  Confirmer SERVICE_ROLE présent ; préférer build avec p_establishment_id always
C1  add-organizations-v1.sql                   → step8  ★ LOCK creations cols
C2  add-org-shared-quotas-compat-v1.sql        → step9 compat (4-arg wrappers, pas DROP)
C3  fix-org-service-role-grants-v1.sql         → step10
C4  (opt) duplicates readonly = 0 rows
C5  (opt) add-org-primary-unique-v1.sql        → step11
─── FINAL ── verify-prod-schema-readonly.sql + checkpoint final
```

### Journal opérateur (à remplir)

| Step | Heure UTC | OK? | Notes |
| --- | --- | --- | --- |
| Backup | | | |
| Pre-verify | | | |
| #1 … #11 | | | |

---

## 9. Tests fonctionnels post-migration (sans deploy Live)

Exécuter **après** SQL + **après** deploy Production autorisé (hors scope actuel). Tant que gel actif : valider uniquement au niveau SQL / Preview.

### 9.1 Immédiatement après SQL (SQL Editor / smoke readonly)

| # | Test | Attendu |
| --- | --- | --- |
| S1 | `select public.expire_stripe_payment_graces();` | `0` ou n (idempotent) — **écriture douce** : uniquement si human autorise smoke ; sinon skip |
| S2 | Checkpoint `final` | tous true (sauf shopify/video/primary si différés) |
| S3 | RLS forced sur nouvelles tables | true |
| S4 | `has_table_privilege('anon', … INSERT')` org | false |

### 9.2 Après deploy (réf. `production-post-deploy-tests.md`)

| Vague SQL | Tests min. |
| --- | --- |
| A | Generate Instagram Free ; image Free → 403 ; Premium image si compte test ; expire-graces cron Bearer |
| B | Route calendrier Pro ; 429/idempotency sur double submit |
| C | Création org Business ; invite ; quota partagé ; pas d’insert anon |

### 9.3 Hors scope volontaire

- Stripe Checkout Live, charges réelles  
- `AUTH_RECOVERY_SENDS_ENABLED=1` avant SMTP  
- Shopify write / video live  

---

## 10. Prérequis Service Role / SMTP / Auth / DNS

### 10.1 Vercel Production env (live `vercel env ls production`)

| Variable | État | GO migration SQL ? | GO deploy features ? |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` / `ANON_KEY` | présent | OK | OK |
| `SUPABASE_URL` | présent (~1h) | OK | OK |
| `SUPABASE_SERVICE_ROLE_KEY` | **PRESENT** (env) ; runtime deploy actuel **non garanti** sans redeploy | Wave A–B SQL OK | Features admin/images/org après **redeploy** autorisé |
| `CRON_SECRET` | présent | OK | OK expire-graces |
| `STRIPE_MODE` | présent (garder **test**) | OK | OK fail-closed |
| `STRIPE_SECRET_KEY` | présent | OK | Live **interdit** tant que test |
| `STRIPE_WEBHOOK_SECRET` / `STRIPE_PRICE_*` | absents | OK | NO-GO Live billing |
| `MAIL_FROM` / `RESEND_API_KEY` | présents | OK | OK mail app |
| `NEXT_PUBLIC_SITE_URL` | présent | OK | aligner apex après DNS |
| `AUTH_RECOVERY_SENDS_ENABLED` | unset | **correct** | activer **en dernier** |
| `OPENAI_API_KEY` | présent | OK | OK |
| `ADMIN_USER_IDS` | présent | OK | OK |

**Action humaine SERVICE_ROLE :** Dashboard Prod → Settings → API → `service_role` → Reveal → coller dans Vercel Production (OS clipboard ; pas IDE). Ne jamais commit / chat.

### 10.2 Auth (Phase A appliquée)

| Setting | État live |
| --- | --- |
| Site URL | `https://commercia-ai-one.vercel.app` |
| Redirects | Phase A (recuperation + `/**`) ; stripe-test retiré |
| Custom SMTP | **OFF** (`aria-checked=false`) |
| Resend domain | verified `commercia-ai.com` |

Phase B (apex) : seulement après DNS Valid — voir `production-auth-smtp-prep.md`.

### 10.3 DNS / Vercel domains

| Check | Résultat |
| --- | --- |
| `commercia-ai.com` A/AAAA | **absent** (SOA only) |
| `www` | non résolu |
| MX eforward* | présents — **ne pas toucher** |
| SPF efwd | présent — **ne pas remplacer** |
| Resend DKIM / send CNAMEs | préserver |
| `vercel domains ls` custom | **0** |

### 10.4 Gel / paiements

| Contrôle | État |
| --- | --- |
| Gel builds Production | **maintenir** |
| Stripe LIVE | **interdit** |
| Déploiement Production | **interdit** dans ce dossier |

---

## 11. Critères GO / NO-GO consolidés

### GO pour démarrer Wave A (SQL only)

- [ ] Projet SQL = `syptbvgoahwbhxqotmdr`
- [ ] Backup Free dump **ou** Pro scheduled/PITR prouvé
- [ ] `present_ok` ∧ `absent_ok`
- [ ] Gel Vercel maintenu
- [ ] Approbation humaine explicite « apply Production SQL Wave A »

### GO Wave C (orgs)

- [ ] Wave A+B checkpoints verts
- [ ] `SUPABASE_SERVICE_ROLE_KEY` sur Vercel Prod
- [ ] Build déployé (ou prêt) compatible RPC 5-arg
- [ ] Approbation humaine Business

### GO cutover commercial (hors ce dossier)

- [ ] SQL final vert
- [ ] SMTP ON + probe mail
- [ ] DNS + domaine Vercel Valid
- [ ] Auth Phase B
- [ ] SERVICE_ROLE + cron + Stripe Live checklist
- [ ] Legal non-brouillon
- [ ] Lever gel + deploy + post-deploy tests
- [ ] `AUTH_RECOVERY_SENDS_ENABLED=1` en dernier

### NO-GO immédiat si

- Mauvais projet SQL (Preview)  
- Backup absent sur Free  
- `absent_ok=false` sans plan de reprise  
- Tentative Stripe Live / unfreeze / merge `main` sans gate humaine  

---

## 12. Fichiers de ce dossier

| Fichier | Rôle |
| --- | --- |
| `docs/production-launch/production-migration-execution-dossier.md` | Ce runbook |
| `supabase/verify-prod-pre-migration-readonly.sql` | Gate avant |
| `supabase/verify-prod-post-steps-readonly.sql` | Checks step 1–11 + final |
| `supabase/verify-prod-schema-readonly.sql` | Matrice globale |
| `docs/production-launch/production-supabase-migrations.md` | Plan migrations |
| `docs/production-launch/production-auth-smtp-prep.md` | Auth/SMTP |
| `docs/production-launch/production-dns-vercel-prep.md` | DNS |
| `docs/production-launch/production-rollback-plan.md` | Rollback app/SQL |
| `docs/production-launch/production-post-deploy-tests.md` | Tests post-deploy |

---

## 13. Preuves de non-modification (cette mission)

| Action | Statut |
| --- | --- |
| Migration SQL Production | **Non exécutée** |
| Modification données Production | **Aucune** |
| Déploiement Vercel Production | **Aucun** |
| Stripe LIVE | **Non activé** |
| Gel Vercel | **Non levé** |
| SMTP enable | **Non** (toujours OFF) |
| DNS apply | **Non** |

---

## Verdict honnête — préparation Commercia AI

**Le dossier de migration est prêt ; Commercia AI n’est pas prêt à migrer Production aujourd’hui.**

Points solides : répétition Preview SQL 10/10 + 97 tests unitaires ; écart Prod documenté au bit près ; ordre d’exécution, locks, stop points et checks post-step sont opérationnels ; Auth Phase A et une partie des env Prod (URL, CRON, MAIL_FROM, STRIPE_MODE=test) sont en place.

Bloquants réels : **Free = zéro backup native** (risque majeur si DDL rate) ; **SERVICE_ROLE manquant** pour la vague orgs / admin ; **SMTP OFF** + **DNS apex mort** + **gel** + **pas de Stripe Live** — cohérent avec un soft-launch non commercial, incompatible avec un GO production payante.

**Prochaine action humaine unique recommandée :** (1) dump `pg_dump` Prod ou upgrade Pro backups, (2) coller `SUPABASE_SERVICE_ROLE_KEY` en Production, (3) ordonner explicitement « apply Wave A ». Jusque-là : **NO-GO**.
