# Suivi des retours testeurs

## Classification

| Code | Catégorie | Définition | SLA interne indicatif |
| --- | --- | --- | --- |
| `B1` | Bug bloquant | Empêche inscription, connexion, génération Free, ou perte de données | Corriger avant prochaine vague |
| `B2` | Bug important | Fonction utilisable mais résultat faux / quota incorrect / UX trompeuse | Sprint soft-launch |
| `U` | Amélioration UX | Compréhension, libellés, mobile, clarté | Backlog priorisé |
| `F` | Nouvelle fonctionnalité | Demande hors périmètre actuel | Roadmap |
| `C` | Suggestion commerciale | Prix, offres, argumentaire, packing | Revue business |

## Modèle d’entrée (copier-coller)

```text
ID: T-YYYYMMDD-NNN
Date:
Testeur: (prénom / alias)
Appareil: mobile | desktop | les deux
Navigateur:
Mode: Preview simulations | démo | réel
Page / URL:
Catégorie: B1 | B2 | U | F | C
Titre (1 ligne):
Étapes:
Résultat obtenu:
Résultat attendu:
Capture / lien:
Gravité perçue (1–5):
Notes:
```

## Modèle de résolution

| Champ | Valeur |
| --- | --- |
| ID retour | T-… |
| Statut | `ouvert` · `en cours` · `corrigé local` · `corrigé Prod` · `refusé` · `reporté` |
| Owner | |
| Diagnostic | |
| Correctif (fichiers / commit) | |
| Preuve (test) | |
| Date résolution | |
| Commentaire testeur (si suivi) | |

### Statuts — règles

- `corrigé local` : patch sur branche prep, **pas** déployé Prod (gel actif).
- `corrigé Prod` : uniquement après GO déploiement explicite.
- `refusé` : hors scope (ex. « activer Shopify tout de suite ») — expliquer poliment.
- `reporté` : valide mais après soft-launch.

## Journal

Tenir le fichier [retours-log.md](./retours-log.md) à jour (une section par retour).

## Tri hebdomadaire (équipe)

1. Lister tous les `B1` ouverts → bloquer invitations si > 0 critiques non mitigés.
2. Grouper `U` par page (auth, dashboard, outils, tarifs).
3. Extraire `C` pour la revue commerciale (ne pas promettre dans le guide testeur).
4. Mettre à jour [limites-connues.md](./limites-connues.md) si une limite devient permanente ou levée.
