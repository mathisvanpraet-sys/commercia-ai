# Wave A Production — dossier d’exécution (PRÊT · NON EXÉCUTÉ)

**Date préparation :** 2026-12-16 22:25 · **Prep finale :** 2026-12-16 22:35 · **Meta refresh :** 2026-12-16 22:45  
**Branche :** `prep/production-launch-prep` @ `7b758b9`  
**Projet cible :** `syptbvgoahwbhxqotmdr` (**pas** Preview `livffvwtlwlyrfqetbwz`)  
**Statut technique :** fichiers Wave A **READY** · empreintes **Git blob** dans `production-wave-a-file-fingerprints.json` (`convention=git_blob_raw_bytes`)  
**Git :** A4 `a7eb420…` · docs meta `44b8b39…` · **A2 fail-closed** `7b758b9dee18c2a4fb58fc8d2183da5b156b2086`  
**Exécution SQL :** **NO-GO** jusqu’à ordre humain explicite « apply Production SQL Wave A »

**Interdit dans ce dossier :** migrate sans GO · deploy · unfreeze · DNS · SMTP · Stripe Live · lecture de secrets.  
**Empreintes :** `docs/production-launch/production-wave-a-file-fingerprints.json`

---

## 0. Preuves préalables (re-vérifiées 22:25)

### 0.1 Dump

| Check | Résultat |
| --- | --- |
| Fichier | `%USERPROFILE%\.commercia-local-backups\prod-syptbvgoahwbhxqotmdr-20261216-215114.dump` |
| Taille | **365667** o |
| Manifest | `go=true` · Direct · TOC OK · hors Git |
| Restore isolé | EXIT 0 · counts 16 / 6 / 26 / 16 |
| Rollback Free | Réalisable via restore dump (pas de PITR Dashboard) |

### 0.2 SERVICE_ROLE (noms seulement)

| Check | Résultat |
| --- | --- |
| `vercel env ls production` | `SUPABASE_SERVICE_ROLE_KEY` **PRESENT** · Secret · Production |
| Valeur | **non lue / non affichée** |

### 0.3 Deploy actif vs nouvelle variable

| Check | Résultat |
| --- | --- |
| Deploy Production actif | `commercia-etlw20p3a-…` · Ready · créé **~8h** (13:47) |
| SERVICE_ROLE ajouté | **après** ce deploy (~minutes / `added_ok`) |
| Accès runtime actuel | **NON garanti** — Vercel n’applique les nouvelles env qu’après **redeploy** |
| Ce dossier | **Aucun redeploy** |
| Impact Wave A SQL | **Aucun** — SQL s’applique via SQL Editor (`postgres`), pas via l’app |
| Impact features app (webhook admin, images storage, orgs) | Restent limités jusqu’à deploy autorisé ultérieur |

**Verdict env :** Wave A SQL peut démarrer **sans** redeploy. Features service_role app = gate deploy séparé.

---

## 1. Périmètre Wave A

| Step | Fichier | Rôle |
| --- | --- | --- |
| A1 | `supabase/add-stripe-payment-grace.sql` | Colonne grace + `mark_stripe_past_due` + `expire_stripe_payment_graces` |
| A2 | `supabase/harden-stripe-grace-entitlements.sql` | `record_generation(4)` matérialise grace + fail-closed paused/canceled/incomplete_expired |
| A3 | `supabase/harden-stripe-paused-entitlements-v1.sql` | `effective_subscription_plan` + paused |
| A4a | `supabase/sync-plan-access-v2-lowlock.sql` | CHECK tools low-lock (NOT VALID → VALIDATE → rename) |
| A4b | `supabase/sync-plan-access-v2-after-lowlock.sql` | Reste #4 **sans** DROP/ADD CHECK |
| A5 | `supabase/add-image-creation-rpc.sql` | `record_image_creation(4)` + bucket `creation-images` |

**Hors Wave A :** #6–#11 (B/C), Shopify, video, `add-org-shared-quotas*.sql` (**#9 = Wave C**).

**Ne pas coller** le bloc DROP/ADD CHECK de `sync-plan-access-v2.sql` si A4a a déjà été joué.

---

## 2. Analyse #4 (dans Wave A)

| | |
| --- | --- |
| Risque | `DROP CONSTRAINT` + `ADD CONSTRAINT` sur `creations` → lock écritures generate |
| Mitigation | **A4a lowlock** puis **A4b after-lowlock** |
| Verify mid | `verify-prod-wave-a4-a9-compat-readonly.sql` section `after_step4_lowlock` |
| Verify fin | `verify-prod-post-steps-readonly.sql` → `step4_plan_access` |
| STOP si | VALIDATE échoue · `creations_tool_check_v2` reste · `calendrier`/`visuels` absents du CHECK |
| Rollback | Restore dump **ou** recréer ancienne contrainte depuis inventaire dump/schema |

## 3. Analyse #9 (hors Wave A — préparation)

| | |
| --- | --- |
| Fichier recommandé | `add-org-shared-quotas-compat-v1.sql` (wrappers 4-arg, **pas** DROP) |
| Dépend | Wave A (#5) + Wave B optionnel + **#8 orgs** |
| Lien Wave A | A5 crée `record_image_creation(4)` que #9 compat enveloppera |
| App actuelle | Envoie déjà `p_establishment_id` (build prep) — efficace après deploy |
| Deploy actuel (8h) | Peut encore appeler 4-arg ; compat #9 plus sûr tant que vieux builds existent |
| **Ne pas appliquer #9 dans Wave A** | |

---

## 4. Dépendances & conditions d’arrêt

```text
T0  Dump GO (fait)
T1  verify-prod-pre-migration-readonly.sql
    STOP si present_ok=false OU absent_ok=false
    STOP si projet ≠ syptbvgoahwbhxqotmdr
A1  → step1_grace          STOP si une colonne false
A2  → step2_harden_grace   STOP si false
A3  → step3_paused         STOP si false
A4a → after_step4_lowlock  STOP si contrainte non validée
A4b → step4_plan_access    STOP si usage_media / limits false
A5  → step5_image_rpc      STOP si RPC/bucket false
TF  verify-prod-wave-a-readonly.sql → wave_a_final
    STOP si wave_a_ok incomplet
── POINT D’ARRÊT A ──  (pas de Wave B/C sans nouveau GO)
```

Fenêtre : hors pic si possible (A1 court lock ; A4a VALIDATE plus long).

---

## 5. Procédure d’exécution étape par étape (arrêt obligatoire)

> **Règle d’or :** après **chaque** apply, exécuter le checkpoint readonly.  
> Si **un seul** booléen attendu est `false` → **STOP Wave A** · ne pas enchaîner · noter le step · évaluer rollback.

### T0 — Avant toute DDL

1. Confirmer dump + manifest encore présents (voir §0 / prep finale).  
2. Recalculer SHA256 des **blobs Git** des fichiers A* (`git cat-file blob <rev>:<path>`) et comparer à `production-wave-a-file-fingerprints.json` (`convention=git_blob_raw_bytes` ; mismatch = STOP). Ne pas hasher le working tree Windows (CRLF).  
3. Ouvrir https://supabase.com/dashboard/project/syptbvgoahwbhxqotmdr/sql/new  
4. Badge projet = **Production** `syptbvgoahwbhxqotmdr` uniquement.  
5. Coller `verify-prod-pre-migration-readonly.sql` → Run.  

| Critère | Attendu | Sinon |
| --- | --- | --- |
| `present_ok` | `true` | STOP |
| `absent_ok` | `true` | STOP (migration partielle) |
| `subscriptions_col_count` | `8` | STOP |
| `mark_past_due_has_grace` | `false` | STOP |
| `current_role` | `postgres` | STOP |

**ARRÊT** si échec. Sinon continuer.

### T1 — A1 grace

1. Coller **uniquement** `add-stripe-payment-grace.sql` (SHA = A1 fingerprint) → Run.  
2. Checkpoint : section **step1_grace** de `verify-prod-post-steps-readonly.sql`.  
3. **ARRÊT obligatoire** — GO seulement si toutes colonnes step1 = true.

### T2 — A2 harden grace

1. Coller `harden-stripe-grace-entitlements.sql` → Run.  
2. Checkpoint **step2_harden_grace**.  
3. **ARRÊT** — STOP si `record_generation_mentions_grace` **ou** `_paused` **ou** `_canceled` **ou** `_incomplete_expired` false.

### T3 — A3 paused

1. Coller `harden-stripe-paused-entitlements-v1.sql` → Run.  
2. Checkpoint **step3_paused**.  
3. **ARRÊT** — STOP si `effective_plan_mentions_paused` **ou** `_canceled` **ou** `_incomplete_expired` false.

### T4a — A4a lowlock (+ surveillance verrous §5b)

1. Ouvrir **2e onglet** SQL Editor (monitoring §5b) **avant** VALIDATE.  
2. Coller `sync-plan-access-v2-lowlock.sql` **entier** (3 transactions) → Run.  
3. Pendant / juste après VALIDATE : surveiller verrous (§5b).  
4. Checkpoint : `verify-prod-wave-a4-a9-compat-readonly.sql` → **after_step4_lowlock**.  
5. **ARRÊT** — STOP si `creations_tool_check_v2` reste, ou `convalidated` false, ou calendrier/visuels absents.

### T4b — A4b after-lowlock

1. Coller **uniquement** `sync-plan-access-v2-after-lowlock.sql` (pas le full `sync-plan-access-v2.sql`).  
2. Vérifier SHA = fingerprint **A4b**.  
3. Checkpoint **step4_plan_access**.  
4. **ARRÊT** — STOP si usage/limits false **ou**  
   `effective_plan_still_mentions_paused|canceled|incomplete_expired` false  
   (= régression fail-closed A3).

### T5 — A5 image RPC

1. Coller `add-image-creation-rpc.sql` → Run.  
2. Checkpoint **step5_image_rpc**.  
3. **ARRÊT** — STOP si RPC/bucket false.

### TF — Fin Wave A

1. Coller `verify-prod-wave-a-readonly.sql` → **wave_a_final**.  
2. GO fin seulement si tous flags Wave A true (y compris les 3 mentions paused/canceled/incomplete_expired) et 5-arg encore absents.  
3. Remplir journal §8.  
4. **Ne pas** enchaîner Wave B/C/#9 sans nouveau GO humain.

---

## 5b. Surveillance des verrous pendant A4a (readonly)

Ouvrir un **second** onglet SQL Editor Production **avant** de lancer A4a. Pendant `VALIDATE CONSTRAINT` / autour du DROP+RENAME, exécuter (readonly) :

```sql
-- Lock monitor (READONLY) — run repeatedly during A4a VALIDATE
select
  now() as observed_at,
  pid,
  usename,
  state,
  wait_event_type,
  wait_event,
  left(query, 120) as query_preview,
  age(now(), query_start) as query_age
from pg_stat_activity
where datname = current_database()
  and pid <> pg_backend_pid()
  and state <> 'idle'
order by query_start;

select
  blocked.pid as blocked_pid,
  left(blocked.query, 80) as blocked_query,
  blocking.pid as blocking_pid,
  left(blocking.query, 80) as blocking_query
from pg_stat_activity blocked
join pg_locks bl on bl.pid = blocked.pid and not bl.granted
join pg_locks kl on kl.locktype = bl.locktype
  and kl.database is not distinct from bl.database
  and kl.relation is not distinct from bl.relation
  and kl.page is not distinct from bl.page
  and kl.tuple is not distinct from bl.tuple
  and kl.virtualxid is not distinct from bl.virtualxid
  and kl.transactionid is not distinct from bl.transactionid
  and kl.classid is not distinct from bl.classid
  and kl.objid is not distinct from bl.objid
  and kl.objsubid is not distinct from bl.objsubid
  and kl.granted
join pg_stat_activity blocking on blocking.pid = kl.pid
where blocked.pid <> blocking.pid;
```

| Observation | Action |
| --- | --- |
| VALIDATE actif, pas de file d’attente longue | Continuer ; patienter |
| Sessions `generate` / API bloquées > ~30–60s | Noter ; laisser finir si possible ; **ne pas** tuer postgres |
| Blocage prolongé / incident | STOP après A4a · ne pas lancer A4b · rollback CHECK via dump/schema si besoin |
| Après A4a | Rejouer monitor : plus de VALIDATE / pas de blocked résiduel avant A4b |

**Interdit :** `pg_terminate_backend` sans GO humain incident.

---

## 5c. Détection perte fail-closed paused / canceled / incomplete_expired

| Checkpoint | Colonnes | Si false |
| --- | --- | --- |
| step2_harden_grace | `record_generation_mentions_paused` · `_canceled` · `_incomplete_expired` | STOP — A2 incomplet (trou RPC texte) |
| step3_paused | `effective_plan_mentions_paused` · `_canceled` · `_incomplete_expired` | STOP — A3 incomplet |
| step4_plan_access | `effective_plan_still_mentions_paused` · `_canceled` · `_incomplete_expired` | STOP — **régression A4b** |
| wave_a_final | `record_generation_mentions_*` + `effective_plan_mentions_*` | STOP — Wave A non GO |

Attendu résumé checkpoints :

| Checkpoint | Attendu |
| --- | --- |
| step1 | grace col + expire + `mark_past_due_has_grace=true` |
| step2 | `record_generation` grace + **paused + canceled + incomplete_expired** |
| step3 | effective_plan + **paused + canceled + incomplete_expired** |
| after_step4_lowlock | seul `creations_tool_check` · validated · calendrier+visuels |
| step4 | usage_media + limits + RLS + calendrier+**visuels** + **still_mentions_*** = true |
| step5 | `record_image_creation(4)` + bucket privé |
| wave_a_final | tous flags Wave A true ; 5-arg **absent** |

---

## 6. Checklist GO / NO-GO démarrage Wave A

### GO démarrer (tous requis)

- [x] Dump `.dump` vérifié + restore isolé GO  
- [x] Manifest `go=true`  
- [x] SERVICE_ROLE présent Vercel Prod (noms) — **non requis pour SQL**, requis pour features post-deploy  
- [ ] `verify-prod-pre-migration-readonly.sql` vert **juste avant** apply  
- [ ] Gel Vercel **maintenu** (pas de deploy pendant SQL)  
- [ ] `STRIPE_MODE=test` · pas de Live  
- [ ] **Ordre humain explicite** : « apply Production SQL Wave A »

### NO-GO immédiat

- Projet SQL = Preview  
- `present_ok`/`absent_ok` false (baseline / migration partielle)  
- Dump manquant ou corrompu  
- Ordre humain absent  
- Tenter Wave B/C ou #9 dans la même session sans nouveau GO  

### GO fin Wave A

- [ ] A1…A5 checkpoints verts  
- [ ] `wave_a_final` OK  
- [ ] Journal opérateur rempli  
- [ ] Aucun deploy déclenché  

---

## 7. Rollback depuis dump

| Scénario | Action |
| --- | --- |
| Échec mid-wave | **STOP** · ne pas continuer · noter step |
| Fonctions OR REPLACE | Rejouer définitions depuis dump / scripts antérieurs |
| Tables IF NOT EXISTS | Ne pas DROP prod peuplée · prefer restore |
| CHECK #4 | Recréer contrainte ancienne depuis schema dump |
| Incident majeur | Restore dump sur **projet neuf** ou cluster local jetable (déjà prouvé) puis cutover humain |
| App | Aucun redeploy = surface app inchangée pendant SQL |

**Preuve rollback technique :** restore isolé 21:55 déjà **GO** sur ce dump.

---

## 8. Journal opérateur (à remplir le jour J)

| Step | Heure UTC | OK? | Notes |
| --- | --- | --- | --- |
| Pre-verify | | | |
| A1 grace | | | |
| A2 harden | | | |
| A3 paused | | | |
| A4a lowlock | | | |
| A4b after-lowlock | | | |
| A5 image RPC | | | |
| wave_a_final | | | |

---

## 9. Dernier contrôle technique (2026-12-16 22:30) — lecture seule

### Migrations vérifiées

| Step | Fichier | Ordre/deps | Ops destructives | GO/NO-GO indépendant | Verdict fichier |
| --- | --- | --- | --- | --- | --- |
| A1 | `add-stripe-payment-grace.sql` | Baseline billing | Aucune DROP TABLE/DELETE ; ADD COLUMN + OR REPLACE ; UPDATE seulement **dans** RPCs | `step1_grace` | **OK** |
| A2 | `harden-stripe-grace-entitlements.sql` | Après A1 (col grace) | OR REPLACE `record_generation(4)` + fail-closed paused/canceled/incomplete_expired (inline, sans dépendre d’A3) | `step2_harden_grace` | **OK** |
| A3 | `harden-stripe-paused-entitlements-v1.sql` | Après A1 | OR REPLACE `effective_*` + audits ; **pas** de mutation rows | `step3_paused` | **OK** |
| A4a | `sync-plan-access-v2-lowlock.sql` | Après A1–3 reco | DROP CONSTRAINT **attendu** (après VALIDATE) — pas DROP TABLE | `after_step4_lowlock` | **OK** (lock mitigé) |
| A4b | `sync-plan-access-v2-after-lowlock.sql` | Après A4a | Pas de DROP CHECK ; IF NOT EXISTS table ; OR REPLACE | `step4_plan_access` (+ `effective_plan_still_mentions_paused`) | **OK après correctif** |
| A5 | `add-image-creation-rpc.sql` | Après A4 (`usage_media`…) | OR REPLACE RPC 4-arg + INSERT bucket IF | `step5_image_rpc` | **OK** |

### Correction effectuée (repo seulement — **pas** appliquée Prod)

**Défaut trouvé :** A4b / `sync-plan-access-v2.sql` réécrivaient `effective_subscription_plan` **sans** le fail-closed `paused|canceled|incomplete_expired` d’A3 → régression silencieuse si A4b après A3.  
**Fix :** même logique paused réintégrée dans `sync-plan-access-v2-after-lowlock.sql` + `sync-plan-access-v2.sql` ; garde `effective_plan_still_mentions_paused` ajoutée à `step4_plan_access`.

### Dump

Toujours présent · 365667 o · manifest `go=true` · TOC 4 tables · `pg_restore --list` exit 0.

### Exclusions confirmées

Wave A **ne** référence **pas** : `add-org-shared-quotas*.sql` (#9), calendar (#6), api-guards (#7), organizations (#8), primary-unique (#11), shopify/video.

### Risques résiduels (acceptables avec STOP)

1. A4a `VALIDATE CONSTRAINT` — durée / ShareUpdateExclusive  
2. Free plan — rollback = dump local seulement  
3. Deploy Prod actuel sans SERVICE_ROLE runtime — hors scope SQL  
4. Pré-verify live **pas** rejoué dans ce contrôle (humain, juste avant apply)  
5. Fonctions contiennent des `UPDATE` métier — exécutés seulement à l’appel RPC, pas au `CREATE OR REPLACE`

---

## 10. Verdict préparation Wave A (prep finale 22:35)

| Question | Verdict |
| --- | --- |
| Fichiers SQL + dossier alignés ? | **OUI** |
| Empreintes SHA256 (blobs Git) ? | **OUI** → `production-wave-a-file-fingerprints.json` (`git_blob_raw_bytes`) |
| Correctifs A4 **commités** Git ? | **OUI** — `a7eb420a1ea734d179c5f9be7faacf1801d83453` |
| Correctif A2 fail-closed **commité** ? | **OUI** — `7b758b9dee18c2a4fb58fc8d2183da5b156b2086` |
| Dump/manifest présents ? | **OUI** · 365667 o · `go=true` |
| Procédure stop-par-checkpoint ? | **OUI** §5 |
| Monitor verrous A4a ? | **OUI** §5b |
| Détection perte paused/canceled/incomplete_expired ? | **OUI** step2 + step3 + step4 + wave_a_final |
| Appliquer SQL maintenant ? | **NO-GO** — attendre phrase humaine explicite distincte |

**Avant apply :** recalculer SHA256 des **blobs Git** (`git cat-file blob <oid>`) vs manifeste (pas le working tree CRLF).  
**Puis :** `apply Production SQL Wave A` → §5.
