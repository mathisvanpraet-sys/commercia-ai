# Historique des créations en mode démo

## Objectif

Les générations en mode démo doivent apparaître dans **Mes créations**, être marquées clairement comme démonstration, et **ne jamais** incrémenter `usage_months.generation_count` ni consommer les crédits Free.

## Contrainte actuelle (sans migration)

- RLS `creations` : `SELECT` + `DELETE` pour `authenticated`, **pas d’INSERT**.
- Les écritures live passent par `record_generation` (SECURITY DEFINER), qui **incrémente toujours** `generation_count` même si `p_demo = true`.
- Donc : appeler `record_generation` en démo = bug de débit (corrigé en Prod par skip RPC, commit `78734f4`).

## Solution appliquée (app-only)

`lib/server/save-demo-creation.ts` :

1. Compose le texte démo (pas d’appel OpenAI).
2. Insère une ligne `creations` avec `demo = true` et `user_id` = utilisateur authentifié.
3. Utilise le **service role** côté serveur (même pattern que `POST /api/creations/[id]/duplicate`).
4. Ne touche **jamais** à `usage_months` / `record_generation`.

Isolation : l’owner est forcé à `auth.uid()` côté serveur ; la liste reste filtrée par RLS `user_id = auth.uid()`.

## Blocage initial Preview (2026-12-17) puis GRANT

Avant GRANT, l’insert service-role échouait avec `42501 permission denied for table creations`
(`schema.sql` fait `revoke all on creations` sans re-grant `INSERT` à `service_role`).

Les générations démo répondaient déjà (texte + `demo:true` + **aucun** débit), mais
`persisted:false` tant que le grant manquait.

**Preview** (`livffvwtlwlyrfqetbwz`) : GRANT `service_role` SELECT+INSERT(+DELETE) appliqué ;
vérifier avec `supabase/verify-creations-grants-preview-readonly.sql` (`sr_insert=true`,
`auth_insert=false`). Smoke attendu : `persisted:true` + ligne `demo:true` dans Mes créations.

**Production** (`syptbvgoahwbhxqotmdr`) : **pas** de GRANT dans cette livraison — GO SQL humain
séparé si l’historique démo Prod est requis.

### Grant minimal (script versionné — Preview déjà GO ; Prod = GO séparé)

Fichier canonique : `supabase/proposal-grant-creations-service-role-v1.sql`

```sql
-- PROPOSAL ONLY — Preview livffvwtlwlyrfqetbwz — NEVER Production without separate GO
grant select, insert, delete on table public.creations to service_role;
```

Inventaire readonly (sans écriture) : `supabase/verify-creations-grants-preview-readonly.sql`

```sql
select
  has_table_privilege('service_role', 'public.creations', 'INSERT') as sr_insert,
  has_table_privilege('authenticated', 'public.creations', 'INSERT') as auth_insert;
-- EXPECT after GO: sr_insert=true, auth_insert=false
```

**42501 ≠ RLS** : `service_role` bypass RLS ; l’échec est un **GRANT** manquant après `revoke all` dans `schema.sql`.

## Migration SQL proposée (non exécutée)

Quand un GO migration Preview/Prod sera donné, préférer **soit** le grant ci-dessus (réutilise le helper app), **soit** une RPC dédiée :

```sql
-- PROPOSAL ONLY — do not run without explicit GO
create or replace function public.record_demo_creation(
  p_tool text,
  p_title text,
  p_content text
) returns public.creations
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  row public.creations;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  insert into public.creations (user_id, tool, title, content, demo)
  values (uid, p_tool, btrim(p_title), p_content, true)
  returning * into row;
  return row;
end;
$$;

revoke all on function public.record_demo_creation(text, text, text) from public, anon;
grant execute on function public.record_demo_creation(text, text, text) to authenticated;
```

Avantage : plus besoin du service role pour ce chemin ; zéro risque d’incrément d’usage.

## UI

Sur `/creations`, les entrées avec `demo = true` affichent le badge **Démo** (distinct des créations réelles).
