# État génération d’images Premium — soft-launch

**Date audit :** 2026-12-17  
**Règle :** aucun crédit OpenAI dépensé pour cet audit ; aucune donnée Prod modifiée.

## Synthèse

| Point | État |
| --- | --- |
| Outil `visuels` | `operational: true`, `minPlan: premium` |
| Quota Free | 0 images (refus attendu) |
| Quota Premium | 20 / mois |
| Ordre API (local fix) | auth → plan/quota → provider → storage → RPC |
| Mode démo | **Ne s’applique pas** aux images |
| Bucket `creation-images` | Requis + SERVICE_ROLE pour upload |
| Shopify / vidéos | Hors scope images ; toujours non opérationnels |

## Testable sans OpenAI

- Free / unauth → 401 ou 403 plan (smoke `scripts/testers-journey-smoke.mjs`, `scripts/tmp-preview-media-gates-smoke.mjs`)
- Unit tests plan + storage + gate order (`lib/media/plv-image-quota-gate.test.ts`)

## Bloquants pour un testeur Free

Les images Premium ne font **pas** partie du parcours Free. Message attendu : inclus à partir de Premium.

## Bloquants pour un testeur Premium (équipe)

1. Compte Premium (Stripe TEST)  
2. `OPENAI_API_KEY` sur le déploiement  
3. `SUPABASE_SERVICE_ROLE_KEY` + bucket/RPC image  
4. Autorisation explicite avant toute génération réelle (coût OpenAI)

## Correctif local livré

`app/api/media/image/route.ts` : le gate plan s’exécute **avant** le check fournisseur, pour éviter un 503 « provider » trompeur aux comptes Free.
