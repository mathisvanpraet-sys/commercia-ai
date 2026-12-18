# SERVICE_ROLE → Vercel Production — transfert sécurisé

**But :** ajouter `SUPABASE_SERVICE_ROLE_KEY` sur Vercel **Production** uniquement.  
**Interdit :** coller la clé dans le chat, Git, screenshots partagés, tickets, logs agent.  
**Ne pas :** déployer, modifier Preview, toucher DNS/SMTP/Stripe Live.

## État live

| Scope Vercel | `SUPABASE_SERVICE_ROLE_KEY` | Vérifié |
| --- | --- | --- |
| Production | **PRESENT** (Secret) — **GO** | `npx vercel env ls production` 22:20 — noms seulement ; `phase=added_ok` |
| Preview | présent (Hidden) | ne pas écraser |
| Development | présent (Hidden) | ne pas écraser |

**Prérequis backup (levés) :** dump Prod + restore isolé **GO**.  
**Note :** aucun nouvel essai de transfert automatique ; valeur jamais affichée. Effective au prochain deploy autorisé.

## Pourquoi l’agent ne colle pas la clé tout seul

| Tentative | Résultat observé |
| --- | --- |
| Reveal Dashboard IDE | Clé visible dans l’UI (passkey parfois) |
| Copy navigateur embarqué | Toast « Copied » mais **presse-papiers OS ≠ JWT** |
| Script clipboard → `vercel env add` | `clipboard_not_jwt` |
| Contournement passkey | **Interdit** |

→ Transfert = **une action humaine** (Reveal+Copy OS) + GUI agent qui valide et pousse sans journaliser.

## Bug corrigé (2026-12-16 22:15)

| | |
| --- | --- |
| Symptoôme | `ActionPreferenceStopException` / `RemoteException` au clic Transférer |
| Commande | `$ls = & npx … env ls production 2>&1` sous `$ErrorActionPreference = "Stop"` |
| Origine warn | env shell `npm_config_devdir` (injecté Cursor) → `npm warn Unknown env config "devdir"` sur **stderr** |
| Effet | PowerShell traite le warning stderr comme erreur terminante → StopException |
| Fix | `Invoke-NpxVercel` via `ProcessStartInfo` ; scrub `npm_config_devdir` enfant ; succès = `ExitCode` + présence nom, **pas** stderr vide |
| Tests | `.\scripts\transfer-prod-service-role-gui.tests.ps1` → GO ; legacy `2>&1` prouve encore le throw |

## Procédure recommandée (~2 min)

### Option A — GUI agent (préférée)

1. Laisser ouverte la boîte **« Commercia AI — SERVICE_ROLE → Vercel Production »**  
   (relance : `.\scripts\transfer-prod-service-role-gui.ps1`).
2. **Chrome/Edge système** →  
   https://supabase.com/dashboard/project/syptbvgoahwbhxqotmdr/settings/api-keys/legacy  
   Confirmer projet **Production** `syptbvgoahwbhxqotmdr`.
3. Ligne **service_role** → **Reveal** (passkey OK) → **Copy**.
4. Coller dans la GUI (champ masqué) → **Transférer vers Production**.
5. Attendu : message succès ; status local  
   `%USERPROFILE%\.commercia-local-backups\service-role-transfer-status.json` → `phase=added_ok`.
6. Vérif sans valeur :  
   `npx vercel env ls production | Select-String SERVICE_ROLE`
7. Effacer le presse-papiers (copier `ok`).

La GUI :
- vérifie JWT (`role=service_role`, `ref=syptbvgoahwbhxqotmdr`) **sans afficher** la clé ;
- exécute `vercel env add SUPABASE_SERVICE_ROLE_KEY production --sensitive` via stdin ;
- **ne déploie pas**.

### Option B — UI Vercel manuelle

1. Même Reveal+Copy OS depuis Supabase Legacy.
2. Vercel → Project **commercia-ai** → Settings → Environment Variables → Add  
   https://vercel.com/mathisvanpraet-6611/commercia-ai/settings/environment-variables?create=true
3. Key = `SUPABASE_SERVICE_ROLE_KEY` · Value = Ctrl+V · Environment = **Production only** · Sensitive → Save.
4. Même vérif `env ls` + clear clipboard.

## Contrôles anti-erreur

| Check | Attendu |
| --- | --- |
| Projet Supabase | ref `syptbvgoahwbhxqotmdr` (pas Preview `livffvwtlwlyrfqetbwz`) |
| JWT `role` | `service_role` |
| JWT `ref` | `syptbvgoahwbhxqotmdr` |
| Scope Vercel | **Production** only |
| Preview | conserve sa propre clé |

## Script alternatif (CLI)

`node scripts/tmp-clipboard-to-prod-service-role.mjs` — lit le presse-papiers OS, mêmes contrôles de shape, jamais d’echo.  
Échoue si le clipboard IDE n’est pas un JWT (`clipboard_not_jwt`) → préférer la GUI.

## Rollback

Vercel → Env → `SUPABASE_SERVICE_ROLE_KEY` Production → Remove (redeploy seulement si déjà déployé après ajout).

## Après succès

1. Mettre à jour `production-blockers-status.md` → SERVICE_ROLE **GO**.  
2. **Ne pas** appliquer les migrations Prod tant que GO humain explicite.  
3. Gel Vercel reste ON ; la variable sera prise au prochain deploy autorisé.
