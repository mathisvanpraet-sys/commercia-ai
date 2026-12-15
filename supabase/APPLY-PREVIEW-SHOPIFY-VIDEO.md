# Application manuelle — Supabase Preview uniquement

**Projet obligatoire :** `livffvwtlwlyrfqetbwz`  
**Interdit :** Production `syptbvgoahwbhxqotmdr`, branche `main`, fichier `.env.local`

## Avant de coller

1. Ouvrir https://supabase.com/dashboard/project/livffvwtlwlyrfqetbwz  
2. Vérifier l’URL / Project ref = `livffvwtlwlyrfqetbwz` (pas un autre projet).  
3. Aller dans **SQL Editor** → New query.

## Ordre d’exécution (3 migrations + 2 vérifs)

| # | Fichier | Effet |
|---|---------|--------|
| 1 | `supabase/add-shopify-connections-v1.sql` | Table + RLS forcée + grants `service_role` |
| 2 | `supabase/add-shopify-change-log-v1.sql` | Journal + RLS forcée + grants `service_role` |
| 3 | `supabase/add-video-storage-v1.sql` | Bucket privé `creation-videos` + policies select/delete own |
| 4 | `supabase/verify-shopify-preview-readonly.sql` | Lecture seule |
| 5 | `supabase/verify-video-storage-preview-readonly.sql` | Lecture seule |

Pour chaque fichier 1→3 : coller le contenu entier → **Run**.  
Attendre « Success » avant le suivant.

## Résultats attendus (vérifs)

**Shopify**
- `organizations_exists` = true  
- `shopify_connections_exists` / `shopify_change_log_exists` = true  
- `rls_enabled` + `rls_forced` = true pour les deux tables  
- grants : `service_role` avec SELECT/INSERT/UPDATE/DELETE ; **pas** de lignes `anon` / `authenticated`  
- index `shopify_connections_org_shop_uidx` présent  

**Vidéo**
- une ligne `creation-videos` avec `public = false`  
- policies `creation_videos_select_own` et `creation_videos_delete_own`  
- pas de policy INSERT authentifiée pour ce bucket  

## Ne pas faire

- Ne pas coller ces SQL sur Production.  
- Ne pas activer `VIDEO_LIVE_ENABLED` ni `SHOPIFY_LIVE_WRITE` ici.  
- Ne pas supprimer de données existantes.
