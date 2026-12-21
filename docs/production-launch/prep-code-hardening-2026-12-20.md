# Durcissement code Preview — 21 décembre 2026

Branche : `prep/finalization-launch-20261218`  
HEAD de référence : `c547a91ba92c8839050ae9c846365714cdd91505`  
Production : gelée. Aucun merge, deploy, SQL Production, Stripe LIVE, DNS.

## Correctifs code (sans accès Production)

- Quota avis / calendrier : le client ne peut plus forcer `demo: true`.
- Assist avis / calendrier / PLV : gate org (viewer bloqué) + admin client requis.
- Overlay org : client administratif manquant → compte illisible, plus de fallback solo.
- Quota média : `42P01` / `PGRST205` uniquement si `usage_media_months` est nommé.
- Caps org (membres, établissements, campagnes) : erreur de count → 503.
- Duplication de campagne : même plafond d’actives.
- Shopify uninstall : 503 si la révocation échoue.
- Inscription : 18+ côté UI et API.
- Pages privées : e-mail non confirmé → `/verifier-email`.
- Déconnexion header marketing : `/api/auth/logout`.
- Webhook Checkout : UUID + concordance `client_reference_id` / `metadata.user_id`.
- Statut Stripe `incomplete` → offre Free.
- Génération : JSON invalide → 400.
- Checkout / portail / reset / suppression : limite IP persistante (Wave B).
- Sitemap : brouillons légaux `noindex` exclus tant qu’ils ne sont pas validés.
- Feedback : `PGRST205` / fonction absente uniquement si `tester_feedback` ou le RPC est nommé.
- `record_generation` / image / vidéo : retry 6→5 arguments si l’overload est absent ou ambigu. Les erreurs d’organisation (`organization selection required`) ne sont jamais rejouées en 5-arg `LIMIT 1`.
- Wave B : rate-limit authentifié et IP persistants. Plus de fallback mémoire en chemin live. Magasin absent → 503.
- Wave B SQL : `FORCE ROW LEVEL SECURITY` sur les 4 tables de garde ; `generate:videos` plafonné à 6/min.

## État réel — Preview vs Production

Relecture lecture seule du 21 décembre 2026 sur Preview `livffvwtlwlyrfqetbwz` uniquement. Cette passe documentaire n’a exécuté aucun SQL d’écriture.

### Preview `livffvwtlwlyrfqetbwz` — migrations effectivement appliquées

| Vague / durcissement | État Preview | Constats vérifiés |
| --- | --- | --- |
| Wave A | présente | grâce Stripe, `expire_stripe_payment_graces`, `record_generation` 4-arg, `usage_media_months`, bucket `creation-images` |
| Wave B / B2 | appliquée | 4 tables `api_*`, `claim_rate_limit`, FORCE RLS |
| Wave B / B3 | appliquée | `api_ip_rate_windows`, `claim_ip_rate_limit`, FORCE RLS |
| Wave C | présente | orgs, membres, invitations, établissements, `is_org_member`, RPC 5/6-arg, suspension, billing org |
| H1 | appliquée | `creations` FORCE RLS ; SELECT/DELETE limités au propriétaire (`owner_only`) |
| H2 | appliquée | invitations FORCE RLS ; `authenticated` ne peut pas lire `token_hash` |

Checkpoint image après Wave C : `record_image_creation(4)` **absent**. Les signatures 5 et 6 arguments sont **présentes**. L’application appelle `record_image_creation` via `callRecordRpc` (retry 6→5). Ne pas recréer la fonction 4-arg.

### Production `syptbvgoahwbhxqotmdr` — gelée, migrations non appliquées

Production n’a **pas** reçu B2, B3, Wave C, H1 ni H2 dans cette passe. Aucun SQL Production, aucun deploy, aucun Stripe LIVE. Les suivis Preview restent interdits sur Production sans ordre humain distinct.

Procédure manuelle Preview (identité, checkpoints, rollback) : `docs/production-launch/preview-sql-apply-procedure.md`.

## Dépendances et ordre d’application (Preview uniquement)

Les fichiers ci-dessous restent le chemin Preview. Sur Preview, B2, B3, H1 et H2 sont déjà appliqués : un inventaire T1 vrai se **saute**. GO humain obligatoire pour tout rejeu. Jamais Production.

**Wave A (déjà le socle quotas / billing)**  
Ne pas rejouer Wave A pour ces correctifs. Les migrations ci-dessous ne modifient pas `record_generation`, `usage_months`, `subscriptions` ni les grâces Stripe.

**Wave B (gardes API)**  
1. `supabase/add-api-request-guards.sql`  
2. `supabase/add-ip-rate-windows-v1.sql`  
Rollback Wave B : `supabase/rollback-ip-rate-windows-v1.sql` s’il a été appliqué, puis `supabase/rollback-api-request-guards-v1.sql`.

**Wave C (organisations) puis durcissements d’accès**  
3. Wave C déjà en place sur Preview : `supabase/add-organizations-v1.sql` (prérequis de `is_org_member` et `organization_invitations`).  
4. `supabase/harden-creations-select-owner-v1.sql`  
5. `supabase/harden-org-invitations-select-v1.sql` (exige Wave C : table invitations + `is_org_member`)  
Si `add-organizations-v1.sql` est rejoué, réappliquer l’étape 4 : Wave C recrée `creations_select` org-membre.  
Rollbacks : `rollback-harden-creations-select-owner-v1.sql`, `rollback-harden-org-invitations-select-v1.sql`.

Vérifications lecture seule :

- `supabase/verify-preview-migration-inventory-readonly.sql`
- `supabase/verify-harden-creations-invitations-readonly.sql`
- `supabase/verify-ip-rate-windows-readonly.sql`

État Preview vérifié après B2/B3/H1/H2 :

- `creations_select` / `creations_delete` : propriétaire uniquement ;
- `authenticated` ne lit plus `token_hash` ;
- FORCE RLS true sur `creations`, `organization_invitations`, tables calendrier, gardes API et IP.

Ces constats catalogue ne remplacent pas un test live à deux comptes PostgREST.

## Hors de cette passe

Confirm email / SMTP Production, pages légales, DNS, Wave B/C/H1/H2 Production, Stripe LIVE, revue humaine de la PR #3, deploy Production.
