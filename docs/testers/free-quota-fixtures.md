# Fixtures Free isolées — quotas (Preview)

**Règle :** comptes jetables uniquement. Ne pas modifier les comptes réels. Ne pas contourner les quotas Free (5 textes / mois).

## Pourquoi de nouvelles fixtures

Les smokes précédents peuvent avoir épuisé le quota Free (`5/5`). Les prochains tests de débit doivent partir d’un compte **neuf**, isolé, sans historique.

## Convention

- E-mail : alias interne `…+commercia.quota.<stamp>@…` (boîte propriétaire)
- Offre : Free
- Fichier secrets : `%TEMP%` uniquement — jamais Git, jamais chat
- Preview host only : `livffvwtlwlyrfqetbwz.supabase.co`
- Mode démo : 0 débit
- Mode réel : 1 crédit / génération réussie ; échec fournisseur = 0 débit

## Provision

Après Preview Ready du SHA à tester :

```powershell
$env:PREVIEW_DEPLOYMENT_URL = "<url Preview Ready>"
node scripts/preview-provision-free-quota-fixtures.mjs
```

Le script crée **deux** comptes Free neufs (`quota.a` / `quota.b`) et écrit `%TEMP%\cmai-free-quota-fixtures.json`. Il ne réutilise aucun compte existant et ne contourne pas les quotas.

Si `confirmationRequired: true`, confirmer **uniquement** ces alias fixture. Ne pas confirmer / reset des comptes commerçants.

## État préparé le 2026-12-18

Preview : dernier déploiement Ready CLI de `prep/finalization-launch-20261218` (URL communiquée avec l’invitation).

| Fixture | Alias interne | Plan | Quota texte |
| --- | --- | --- | --- |
| A | `mathisvanpraet+commercia.quota.a.1797611245309@gmail.com` | Free | 0 / 5 |
| B | `mathisvanpraet+commercia.quota.b.1797611245309@gmail.com` | Free | 0 / 5 |

Comptes confirmés, connectables, **aucune génération** effectuée. Secrets uniquement dans `%TEMP%\cmai-free-quota-fixtures.json`.

Vérification :

```powershell
$env:PREVIEW_DEPLOYMENT_URL = "<url Preview Ready actuelle>"
node scripts/preview-provision-free-quota-fixtures.mjs verify
```

## Smoke suivant

Copier ensuite les comptes A/B confirmés vers le fichier multi-smoke, sans coller les secrets dans le chat :

```powershell
$env:PREVIEW_DEPLOYMENT_URL = "<url Preview Ready>"
$env:PREVIEW_CREDS_FILE = "$env:TEMP\cmai-smoke-multi-creds.json"
node scripts/preview-functional-quota-smoke.mjs
```

Les identifiants Free isolés restent dans `%TEMP%\cmai-free-quota-fixtures.json` (`a` / `b`).

Attendu : démo sans débit ; réel +1 ; remaining décrémenté ; isolation A/B ; pas de bypass quota.
