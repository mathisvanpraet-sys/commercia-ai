# Récupération WIP + SEO — 17/12/2026

## Contexte

Après le déploiement Prod du correctif SEO (`32fb4e5`), le working tree a été réouvert avec le WIP stashed (`wip-before-seo-deploy-20261217`). Un conflit avait été signalé sur `lib/seo-metadata.test.ts` au `stash pop`.

## Vérifications effectuées

| Élément | Résultat |
| --- | --- |
| Commit SEO `32fb4e5` | Présent en HEAD ; 8 fichiers SEO uniquement |
| Fichiers SEO vs HEAD | **CLEAN** (aucune modification locale écrasant le fix) |
| Hash `lib/seo-metadata.test.ts` | HEAD = working tree = blob untracked du stash (`3976d9f6…`) — **identique** |
| Stash `stash@{0}` | **Conservé** (pas de `stash drop`) |
| WIP tracked | Restauré (billing, dashboard, layouts, media, docs, etc.) |

## Interprétation du « conflit »

Le stash contenait `lib/seo-metadata.test.ts` en **untracked**. Après commit SEO, le fichier existait déjà sur disque avec le **même contenu**. Git a refusé d’écraser → message d’erreur, stash gardé. **Aucune perte** : le correctif SEO et le test sont intacts.

Les pages SEO encore listées dans le *patch* du stash (`mentions-legales`, etc.) correspondent à l’état **pré-commit** ; le working tree actuel suit HEAD pour ces fichiers (correctif déployé préservé).

## Sauvegarde complète

`%USERPROFILE%\.commercia-local-backups\testers-prep-20261217-123716\`

Contient : `HEAD.txt`, `git-status.txt`, `stash-tracked.patch`, `stash-full.patch`, `workdir-diff-vs-HEAD.patch`, snapshot workdir (sans `node_modules` / `.next` / `.git`).

## Règle

Ne pas `git stash drop` tant que la vague testeurs n’a pas confirmé que tout le WIP utile est bien présent localement et sauvegardé.
