# Analyse #4 low-lock + #9 compat (ne pas appliquer sans GO humain)

## `sync-plan-access-v2-lowlock.sql` (#4)

| | |
| --- | --- |
| **Dépendances** | Table `public.creations` + contrainte `creations_tool_check` existante |
| **Effet** | Élargit le CHECK tools (ajoute visuels/plv/avis/videos/shopify) avec moins de lock |
| **Risques** | VALIDATE peut échouer si une ligne viole le nouveau CHECK (improbable : élargissement) ; fenêtre où 2 contraintes coexistent |
| **Après** | Exécuter `sync-plan-access-v2-after-lowlock.sql` (reste **sans** DROP/ADD CHECK) |
| **Rollback** | `DROP CONSTRAINT creations_tool_check` puis recréer l’ancienne définition (inventaire Prod sauvegardé) ; ou restore dump |
| **Verify** | `supabase/verify-prod-wave-a4-a9-compat-readonly.sql` section step4 |
| **Correctif 2026-12-16** | `effective_subscription_plan` dans after-lowlock / sync-plan-access-v2 **doit** conserver le fail-closed `paused` d’A3 (régression corrigée en repo) |
| **Correctif A2 2026-12-16** | `record_generation(4)` dans `harden-stripe-grace-entitlements.sql` fail-close inline `paused|canceled|incomplete_expired` (sans dépendre d’A3) + verifies step2/wave_a |

## `add-org-shared-quotas-compat-v1.sql` (#9)

| | |
| --- | --- |
| **Dépendances** | `#8` orgs + `#5` image RPC + `usage_media_months` / plan limits |
| **Effet** | 5-arg org-aware RPCs **plus** wrappers 4-arg → `…(null::uuid)` |
| **Risques** | PostgREST overload : appels nommés 4 vs 5 args OK ; appels positionnels ambigus (notre app utilise du nommé) |
| **vs original** | Original **DROP** 4-arg → casse clients sous gel ; compat **ne DROP pas** |
| **Rollback** | Recréer bodies 4-arg depuis `harden-stripe-grace-entitlements` / `add-image-creation-rpc` ; `DROP FUNCTION` 5-arg + `org_billing_for_user` si besoin ; préférer restore |
| **Cleanup post-deploy** | Après build qui envoie toujours `p_establishment_id`, DROP optionnel des 4-arg |
| **Verify** | Même fichier verify + expect 4-arg **et** 5-arg présents |

## App (prep branch, non déployé)

Routes generate / image / plv / avis / calendrier / video assignent toujours `p_establishment_id` (y compris `null`).
