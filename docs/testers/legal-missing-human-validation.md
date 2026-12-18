# Pages légales — informations manquantes (validation humaine)

**Statut :** brouillons. Aucune identité juridique n’a été inventée.  
**Ne pas présenter ces pages comme validées.**

Les pages portent `robots: noindex`. Bannière / textes « brouillon » déjà présents.

## Champs à fournir par l’humain (aucune valeur n’est proposée)

### `/mentions-legales`

- [ ] Raison sociale et forme juridique
- [ ] Adresse complète du siège
- [ ] SIRET
- [ ] Directeur de la publication
- [ ] E-mail d’assistance / support
- [ ] Nom et adresse de l’hébergeur Vercel (reprendre la page légale Vercel au moment de la publication)
- [ ] Nom et adresse de l’hébergeur / sous-traitant Supabase (reprendre la page légale Supabase)
- [ ] Entité Stripe applicable selon le compte marchand réellement configuré

### `/conditions`

- [ ] Relecture conseil (texte explicitement non opposable)
- [ ] Responsabilité en cas d’interruption
- [ ] Droit applicable
- [ ] Tribunal compétent
- [ ] Politique de remboursement éventuelle au-delà de l’annulation Stripe
- [ ] Alignement des prix TTC/HT avec Stripe (Live hors scope actuel)

### `/confidentialite`

- [ ] Bases légales des traitements
- [ ] Durées de conservation
- [ ] Liste des sous-traitants
- [ ] Contact DPO ou responsable de traitement
- [ ] E-mail d’exercice des droits (dépend des mentions)

### `/cookies`

- [ ] Confirmer l’absence d’analytics / publicité dans l’état publié
- [ ] Décider d’un bandeau si un traceur est ajouté plus tard

### `/contact`

- [ ] E-mail réel de support dans les mentions (le formulaire seul ne suffit pas)

## Décisions humaines restantes

- [ ] Indexation publique des pages légales (`index: false` aujourd’hui)
- [ ] Relecture FR SaaS commercial / RGPD
- [ ] Ne pas affirmer « documents validés » dans le marketing testeurs

Checklist existante : `docs/production-launch/production-legal-checklist.md`.
