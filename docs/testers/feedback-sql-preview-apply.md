# Table `tester_feedback` — préparation Preview (ne pas appliquer sans GO)

**Projet autorisé après GO humain :** `livffvwtlwlyrfqetbwz` uniquement.  
**Interdit :** Production `syptbvgoahwbhxqotmdr`.  
**Cette mission n’applique pas le SQL.**

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `supabase/add-tester-feedback-v1.sql` | Création table + RLS + RPC d'envoi + RPC de relecture (own rows) |
| `supabase/verify-tester-feedback-preview-readonly.sql` | Vérification lecture seule après application |
| `app/api/feedback/route.ts` | POST RPC dédiée ; GET liste ses retours ; fallback contact si RPC absente |

## Caractère non destructif

Le script `add-tester-feedback-v1.sql` :

- `CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS`
- `CREATE OR REPLACE FUNCTION` (remplace uniquement la fonction feedback)
- `ENABLE` / `FORCE ROW LEVEL SECURITY`
- `REVOKE` des droits table pour `public`, `anon`, `authenticated`
- `GRANT EXECUTE` de la RPC aux `authenticated` seulement
- **Aucun** `DROP`, `TRUNCATE`, `DELETE`, `ALTER` destructif, ni modification d’autres tables

Effet de bord acceptable : les nouveaux retours iront dans `tester_feedback` au lieu du fallback contact. Les messages contact déjà stockés ne sont pas migrés ni supprimés.

## Application (après autorisation uniquement)

1. Confirmer le projet Dashboard = `livffvwtlwlyrfqetbwz` (pas Production).
2. SQL Editor → coller `supabase/add-tester-feedback-v1.sql` → Run.
3. Exécuter `supabase/verify-tester-feedback-preview-readonly.sql`.
4. Smoke : compte Preview connecté → `/retours` → envoi ; anonyme → 401.
5. Ne pas appliquer en Production.

## Fallback actuel (table absente)

Tant que le SQL n’est pas appliqué, un retour authentifié est enregistré via `submit_contact_message` avec un préfixe `tester_feedback`. Ça fonctionne pour les premiers tests, mais mélange retours et contact.
