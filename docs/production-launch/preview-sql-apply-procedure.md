# Procédure d’application SQL — Supabase Preview uniquement

**Branche de référence :** `prep/finalization-launch-20261218`  
**Cible unique :** Preview `livffvwtlwlyrfqetbwz` (`commercia-ai-preview`)  
**Interdit :** Production `syptbvgoahwbhxqotmdr`  
**Statut de ce dossier :** documentation alignée sur l’inventaire Preview du 21 décembre 2026. Cette passe documentaire n’a exécuté **aucun SQL d’écriture**. Aucune base Production n’a été lue ni modifiée.

Cette procédure reste le chemin manuel Preview. Elle n’autorise pas une nouvelle exécution sans GO humain. Un checkpoint déjà vrai se saute.

Ne pas suivre `production-wave-a-execution-checklist.md` ni `production-migration-execution-dossier.md` §4 pour ce travail : ces dossiers ouvrent le SQL Editor **Production**.

---

## État vérifié — Preview vs Production

### Preview `livffvwtlwlyrfqetbwz` — migrations effectivement appliquées

Relecture lecture seule, rôle catalogue, projet Preview confirmé.

| Élément | État Preview |
| --- | --- |
| Wave A | présente : grâce Stripe, `expire_stripe_payment_graces`, `record_generation(4)`, `usage_media_months`, bucket `creation-images` |
| Wave B / B2 | appliquée : 4 tables `api_*`, `claim_rate_limit`, FORCE RLS |
| Wave B / B3 | appliquée : `api_ip_rate_windows`, `claim_ip_rate_limit`, FORCE RLS |
| Wave C | présente : orgs, membres, invitations, établissements, `is_org_member`, `record_generation` 5/6, billing org, suspension |
| Image RPC | `record_image_creation(4)` **absent** ; signatures 5 et 6 arguments **présentes** |
| H1 | appliquée : `creations` FORCE RLS ; SELECT/DELETE propriétaire uniquement |
| H2 | appliquée : invitations FORCE RLS ; `authenticated` ne lit pas `token_hash` |

L’application débite les images via `callRecordRpc` (retry 6→5). **Ne pas recréer** `record_image_creation(4)`.

### Production `syptbvgoahwbhxqotmdr` — gelée

Wave B, Wave C, H1 et H2 **non appliquées**. Aucun SQL Production, deploy, DNS ou Stripe LIVE.

---

## 0. Garde-fous anti-Production (obligatoires)

Les fichiers SQL **ne peuvent pas** empêcher un collage dans le mauvais projet. Le SQL Editor n’a pas de verrou de ref. Plusieurs fichiers Wave A ont encore un en-tête faible (`unless you run it there`) ou ciblent Production dans le commentaire (`sync-plan-access-v2-lowlock.sql`, `sync-plan-access-v2-after-lowlock.sql`). **Ignorer ces commentaires pour cette procédure Preview.**

Arrêt immédiat si **un seul** de ces contrôles échoue :

1. URL navigateur = `https://supabase.com/dashboard/project/livffvwtlwlyrfqetbwz/...`
2. L’URL **ne contient pas** `syptbvgoahwbhxqotmdr`
3. Nom de projet affiché = Preview / `commercia-ai-preview`, jamais le projet Production
4. Tous les onglets Production (Supabase + Vercel Production) sont fermés
5. Ne pas charger `.env.local` : il peut pointer vers Production
6. Ne pas lancer `scripts/apply-preview-sql.mjs` sans GO humain. Même ce script refuse l’hôte Production, le chemin sûr reste le SQL Editor Preview
7. En cas de doute sur le projet : **STOP**, ne rien coller

Phrase humaine minimale avant toute écriture : **« apply Preview SQL »** + vague autorisée (`Wave A` / `Wave B` / `Wave C` / `hardenings`).

---

## 1. Ordre exact

Les vagues sont séquentielles. Une étape déjà vraie à l’inventaire se **saute**. On ne saute jamais une étape manquante pour en appliquer une plus tardive.

### Wave A — billing / quotas / images

| Step | Fichier | Prérequis | Produit |
| --- | --- | --- | --- |
| A0 | SKIP `add-stripe-billing.sql` | `subscriptions` déjà présent | socle billing |
| A1 | `add-stripe-payment-grace.sql` | A0 | grâce 7 j + `expire_stripe_payment_graces` |
| A2 | `harden-stripe-grace-entitlements.sql` | A1 | `record_generation(4)` fail-closed |
| A3 | `harden-stripe-paused-entitlements-v1.sql` | A1 | paused/canceled/incomplete_expired → free |
| A4a | `sync-plan-access-v2-lowlock.sql` | A1–A3 | CHECK tools low-lock |
| A4b | `sync-plan-access-v2-after-lowlock.sql` | A4a vérifié | `usage_media_months` + limites média |
| A5 | `add-image-creation-rpc.sql` | A4b | historique : `record_image_creation(4)` + bucket `creation-images`. Après Wave C Preview : bucket + `record_image_creation` 5/6-arg ; 4-arg image absent |

Ne pas coller le bloc DROP/ADD CHECK de `sync-plan-access-v2.sql` si A4a a déjà été joué.  
**Point d’arrêt A.** Pas de Wave B sans nouveau GO.

### Wave B — calendrier + gardes API

| Step | Fichier | Prérequis | Produit |
| --- | --- | --- | --- |
| B1 | `add-marketing-calendar.sql` | Wave A recommandé (quota texte `calendrier`) | 3 tables calendrier, RLS forcée |
| B2 | `add-api-request-guards.sql` | indépendant de B1 ; Wave A intacte | 4 tables `api_*`, FORCE RLS, `generate:videos` 6/min |
| B3 | `add-ip-rate-windows-v1.sql` | **après B2** | `api_ip_rate_windows` + `claim_ip_rate_limit` service_role |

B2 ne modifie pas `record_generation`, `usage_months`, `subscriptions`.  
**Point d’arrêt B.** Pas de Wave C sans nouveau GO.

Sur Preview au 21 décembre 2026, B2 et B3 sont déjà appliqués.

### Wave C — organisations

| Step | Fichier | Prérequis | Produit |
| --- | --- | --- | --- |
| C0 | GO humain + `SUPABASE_SERVICE_ROLE_KEY` Preview (nom seulement) | Wave A+B checkpoints verts | — |
| C1 | `add-organizations-v1.sql` | `creations` | orgs, membres, invitations, établissements ; colonnes org sur `creations` |
| C2 | `add-org-shared-quotas-compat-v1.sql` | C1 + A5 | RPC 5-arg, **conserve** `record_generation(4)` |
| C3 | `fix-org-service-role-grants-v1.sql` | C1 | GRANT `service_role` tables org |
| C4 | optionnel `add-org-primary-unique-v1.sql` | C1 + 0 doublon primary | index unique primary |

**Ne pas appliquer** `add-org-shared-quotas-v1.sql` sur Preview : il **DROP** les RPC 4-arg.

### Suivi Preview Wave C (après C3, GO séparé)

Ordre déjà documenté dans `supabase/ROLLBACK-ORG-PREVIEW-STRATEGY.md` :

| Step | Fichier | Prérequis |
| --- | --- | --- |
| C5 | `fix-preview-record-generation-4arg-org-billing-v1.sql` | 5-arg déjà live |
| C6 | `add-org-suspension-v1.sql` | C1 |
| C7 | `add-org-suspension-apply-v1.sql` | C6 |
| C8 | `add-org-active-billing-v1.sql` | C5 + C7 |

Laisser `ORG_ACTIVE_BILLING_RPC` unset jusqu’à vérification C8.

Après ce suivi Preview, le checkpoint image n’est plus `record_image_creation(4)`. Attendu live : 5-arg et 6-arg présents, 4-arg image absent, `record_generation(4)` toujours présent.

### Durcissements d’accès (après C1, GO séparé)

| Step | Fichier | Prérequis |
| --- | --- | --- |
| H1 | `harden-creations-select-owner-v1.sql` | `creations` ; si C1 rejoué, **réappliquer H1** |
| H2 | `harden-org-invitations-select-v1.sql` | C1 (`organization_invitations` + `is_org_member`) |

Sur Preview au 21 décembre 2026, H1 et H2 sont déjà appliqués.

Hors de cette procédure : Shopify, video storage, `tester_feedback`, Production.

---

## 2. Vérifications lecture seule

Coller **uniquement** dans le SQL Editor Preview, après le garde-fou §0.

| Quand | Fichier | Notes |
| --- | --- | --- |
| T1 inventaire initial, puis après chaque vague | `verify-preview-migration-inventory-readonly.sql` | n’échoue pas si un objet manque |
| Après B2 et B3 | `verify-ip-rate-windows-readonly.sql` | FORCE RLS, grants, RPC |
| Après H1/H2 | `verify-harden-creations-invitations-readonly.sql` | owner-only, FORCE RLS, invitations absentes OK |
| Après C1 | `verify-org-wave7-preview.sql` | Wave C |
| Après C3 | `verify-org-service-role-grants-readonly.sql` | **seulement si** `organizations` existe |
| Avant C4 | `verify-org-primary-duplicates-readonly.sql` | **seulement si** `establishments` existe ; 0 ligne doublon |
| Avant/après C5–C8 | `verify-org-active-billing-pre-readonly.sql` puis `verify-org-active-billing-post-readonly.sql` | |
| Grants `creations` | `verify-creations-grants-preview-readonly.sql` | |

Ne pas utiliser comme GO Preview :

- `verify-prod-*.sql` (libellés Production ; certains `::regprocedure` cassent si l’objet manque)
- `verify-org-wave7-critical-readonly.sql` (exige la **suppression** des RPC 4-arg, contraire au chemin Preview compat)

`step7_api_guards` de `verify-prod-post-steps-readonly.sql` ne contrôle **pas** FORCE RLS. Pour Preview, le checkpoint Wave B est `verify-ip-rate-windows-readonly.sql`.

---

## 3. Checklist avant / après chaque migration

Journaliser heure UTC, fichier, SHA Git du blob, résultat.

### Avant chaque fichier

- [ ] §0 identité Preview OK
- [ ] GO humain de **cette** étape, pas seulement de la vague précédente
- [ ] Inventaire T1 : prérequis de la ligne présents
- [ ] Fichier collé = fichier nommé, entier, non édité
- [ ] Dump Preview récent si l’étape fait `ALTER` / `DROP POLICY` / `CREATE OR REPLACE` de RPC métier (A1, A4, C1, C2, C5, C8, H1, H2)
- [ ] Aucun deploy, aucun merge, Stripe TEST seulement

### Après chaque fichier

- [ ] Run SQL = succès, pas d’erreur
- [ ] Checkpoint lecture seule de l’étape = attendu
- [ ] Wave A : `record_generation(4)` toujours présent ; 5-arg inchangés tant que Wave C n’est pas jouée
- [ ] Wave B : FORCE RLS true sur les tables créées ; `authenticated`/`anon` sans SELECT table ; vidéos 6/min côté SQL
- [ ] Wave C : `record_generation(4)` **toujours présent** après C2
- [ ] Après Wave C Preview : image 5/6-arg présents ; ne pas exiger `record_image_creation(4)`
- [ ] H1 : `owner_only = true` sur `creations_select` et `creations_delete`
- [ ] H2 : `auth_token_hash_select = false`
- [ ] **STOP** avant l’étape suivante

### Attendus checkpoints

| Après | Attendu |
| --- | --- |
| A1 | `stripe_grace_column` + `rpc_expire_graces` true |
| A2–A3 | RPC texte / `effective_subscription_plan` fail-closed (relecture définition si besoin) |
| A4b | `usage_media_months` true |
| A5 historique, avant Wave C | `rpc_record_image_4` + bucket `creation-images` |
| A5 / image après Wave C Preview | bucket `creation-images` ; `rpc_record_image_5` et `rpc_record_image_6` true ; `rpc_record_image_4` false attendu |
| B1 | 3 tables calendrier + `rls_forced` true |
| B2 | 4 tables `api_*` + `claim_rate_limit` + FORCE RLS ; `claim_ip_*` encore false tant que B3 n’est pas joué |
| B3 | `api_ip_rate_windows` + FORCE RLS ; `anon`/`authenticated` EXECUTE IP = false ; `service_role` EXECUTE = true |
| C1 |  tables org + `is_org_member` |
| C2 | 5-arg true ; `record_generation(4)` **encore** true |
| C3 | `sr_organizations_insert` true |
| H1 | `owner_only` true ; `rls_forced` true |
| H2 | invitations présentes ; `auth_token_hash_select` false ; `invitations_rls_forced` true |

Checkpoint A5 obsolète sur Preview actuel : ne plus traiter `rpc_record_image_4 = false` comme un échec Wave A si Wave C est déjà en place.

---

## 4. Critères d’arrêt

**STOP immédiat, ne pas enchaîner**, si :

- projet ≠ `livffvwtlwlyrfqetbwz` ou doute d’identité
- GO humain absent
- checkpoint false, erreur SQL, ou timeout inexpliqué
- Wave A : perte des mentions paused/canceled/incomplete_expired
- A4a : CHECK non validé, `creations_tool_check_v2` restant, calendrier/visuels absents
- B2 appliqué avant que l’inventaire Wave A soit cohérent **et** qu’un GO Wave B existe
- B3 appliqué sans `claim_rate_limit`
- C2 a fait disparaître `record_generation(4)` (mauvais fichier : `add-org-shared-quotas-v1.sql`)
- C3 alors que les tables org sont absentes
- H2 alors que `organization_invitations` ou `is_org_member` manque
- H1 : `owner_only` false ou `is_org_member` encore dans `creations_select`
- H2 : `authenticated` peut encore lire `token_hash`
- C4 : la requête doublons primary renvoie au moins une ligne
- tout `DROP TABLE` / `TRUNCATE` / `DELETE` métier non prévu par un rollback nommé
- tentative d’ouvrir Production « juste pour comparer »

`record_image_creation(4)` absent après Wave C n’est **pas** un critère d’arrêt si les signatures 5 et 6 sont présentes.

Reprise : uniquement depuis le premier checkpoint false, après diagnostic humain.

---

## 5. Rollback

Rollback = GO humain distinct. Preview seulement. Jamais Production.

Ordre inverse de l’application.

| Si échec après | Rollback Preview | Perte de données |
| --- | --- | --- |
| B3 | `rollback-ip-rate-windows-v1.sql` | compteurs IP hashés seulement |
| B2 | d’abord rollback IP si B3 joué, puis `rollback-api-request-guards-v1.sql` | compteurs / locks / idempotence seulement |
| H2 | `rollback-harden-org-invitations-select-v1.sql` | aucune ligne ; **rouvre** SELECT `token_hash` |
| H1 | `rollback-harden-creations-select-owner-v1.sql` | aucune ligne ; **rouvre** lecture collègue org |
| C8 | `rollback-org-active-billing-v1.sql` | aucune ; multi-org revient à `LIMIT 1` |
| C7 | `rollback-org-suspension-apply-v1.sql` | aucune |
| C6 | `rollback-org-suspension-v1.sql` seulement si tous `suspended_at` sont null | sinon refus du script |
| C5 | `rollback-preview-record-generation-4arg-v1.sql` seulement si un humain réaccepte le bypass 4-arg | aucune, régression sécurité |
| C1–C3 | pas de DROP org automatique ; restore dump Preview | DROP org = destructif, GO incident |
| Wave A | restore dump / rejouer définitions antérieures | A4 CHECK : restore contrainte depuis inventaire |

Ne jamais DROP les tables métier (`creations`, `subscriptions`, `organizations`) pour « annuler » une vague.  
Ne jamais restaurer le corps 4-arg personnel sans GO sécurité.  
Ne jamais recréer `record_image_creation(4)` pour « réparer » le checkpoint A5 après Wave C.

---

## 6. Étapes à validation humaine

| Gate | Phrase / action humaine |
| --- | --- |
| Identité projet | opérateur confirme Preview à l’écran |
| Dump Preview | GO dump, hors chat, hors Git |
| Démarrer Wave A | « apply Preview SQL Wave A » |
| Fin Wave A | GO lecture checkpoints, puis STOP |
| Démarrer Wave B | « apply Preview SQL Wave B » |
| Réappliquer B2 | si tables présentes mais FORCE RLS false ou vidéos encore 8/min |
| Démarrer B3 | après B2 vert |
| Démarrer Wave C | « apply Preview SQL Wave C » + SERVICE_ROLE Preview déjà présent |
| C4 index primary | GO optionnel après 0 doublon |
| C5–C8 | GO Preview org billing, `ORG_ACTIVE_BILLING_RPC` toujours off |
| H1 puis H2 | « apply Preview SQL hardenings » |
| Réappliquer H1 | après tout rejeu de `add-organizations-v1.sql` |
| Tout rollback | GO rollback nommé |
| Production | **interdit** dans cette procédure, même en lecture d’écriture |

Aucun merge `main`, aucun deploy Vercel, aucun Stripe Live, aucune dépense.

---

## 7. Séquence opérateur

```text
T0  Fermer Production · ouvrir uniquement
    https://supabase.com/dashboard/project/livffvwtlwlyrfqetbwz/sql/new
T1  verify-preview-migration-inventory-readonly.sql
    STOP si identité douteuse
    SKIP chaque step déjà true
── WAVE A (si inventaire incomplet) ── GO humain
A1…A5  un fichier · checkpoint · STOP
    Après Wave C : A5 image = bucket + RPC 5/6, pas le 4-arg
── WAVE B ── GO humain
B1 calendar → B2 guards → verify-ip-rate-windows-readonly.sql
B3 IP windows → verify-ip-rate-windows-readonly.sql
── WAVE C ── GO humain (si inventaire incomplet)
C1 orgs → C2 compat (PAS le DROP 4-arg generation) → C3 grants → C4 optionnel
C5…C8 seulement avec GO billing Preview
── HARDENINGS ── GO humain
H1 creations owner-only → H2 invitations sans token_hash
verify-harden-creations-invitations-readonly.sql
FIN  inventaire readonly · journal · aucun deploy
```

État Preview au 21 décembre 2026 : B2, B3, H1 et H2 déjà appliqués.  
Les routes Wave B s’appuient sur les RPC persistants.  
H1 limite les créations au propriétaire. H2 masque `token_hash` pour `authenticated`.  
Un test live à deux comptes PostgREST reste à faire. Production reste gelée.
