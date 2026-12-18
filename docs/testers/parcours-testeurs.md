# Parcours testeur — Commercia AI

Parcours simple pour un commerçant qui découvre le SaaS. Durée indicative : **20–40 minutes**.

**URL :** Preview Vercel de la branche de finalisation (lien communiqué à l’invitation). Pas la Production.

---

## 1. Découverte

1. Ouvrir la page d’accueil.
2. Lire en quoi consiste Commercia AI (contenu marketing pour commerces).
3. Parcourir **Tarifs** (`/tarifs`) sans s’inscrire.

**Attendu :** offres Free / Premium / Pro / Business lisibles ; vidéos et Shopify marqués **Prévu** / en préparation.

---

## 2. Inscription

1. Cliquer **S’inscrire** (`/inscription`).
2. Renseigner nom, e-mail (personnel ou pro de test), mot de passe (≥ 8 caractères).
3. Valider **Créer mon compte**.

**Attendu :** message de confirmation e-mail **ou** accès direct au tableau de bord selon la config Auth.  
**Astuce :** vérifier le dossier spam si un e-mail de confirmation est demandé.

---

## 3. Connexion

1. Aller sur `/connexion` si besoin.
2. Se connecter avec le même e-mail / mot de passe.
3. Vérifier l’arrivée sur le **tableau de bord**.

**Attendu :** redirection vers `/dashboard` (ou la page demandée via `?next=`).

---

## 4. Tableau de bord

1. Lire le message de bienvenue et l’offre affichée (**Free** pour un nouveau compte).
2. Repérer les **quotas** (texte / images / vidéos).
3. Noter le bandeau ou le tip **mode démo** s’il apparaît.

**Attendu :** Free ≈ **5 textes**, **0 image**, **0 vidéo**. Navigation claire (menu desktop + menu mobile).

---

## 5. Outils IA

1. Ouvrir le menu (☰ sur mobile).
2. Essayer un outil Free : **Instagram**, **Facebook**, **Publications** ou **Descriptions**.
3. Observer les outils verrouillés (Premium / Pro / Business) et ceux marqués **Bientôt**.

**Attendu :** outils Free utilisables ; Premium/Pro accessibles en lecture avec message d’upgrade ; **Vidéos** et **Shopify** = non opérationnels (« Bientôt »).

---

## 6. Première génération

1. Aller dans **Paramètres** → choisir **Démo, sans OpenAI** → Enregistrer *(recommandé pour les premiers essais)*.
2. Ouvrir un outil texte Free (ex. Instagram).
3. Remplir les champs (commerce, sujet, ton) → générer.
4. Copier le résultat si utile.

**Attendu (démo) :** texte d’exemple, bandeau « Démonstration », **aucun** crédit débité.  
**Attendu (réel) :** texte IA, **1 crédit texte** consommé si succès.

---

## 7. Créations

1. Aller dans **Créations**.
2. Retrouver la génération précédente.
3. Vérifier le libellé **Démo** si mode démo.

**Attendu :** historique visible, contenu cohérent avec l’outil utilisé.

---

## 8. Abonnements

1. Retourner sur `/tarifs` (lien menu ou depuis un outil verrouillé).
2. Lire le comparatif et la FAQ quotas / mode démo.
3. *(Optionnel, équipe uniquement)* Checkout Stripe **TEST** avec carte `4242…` — **jamais** une carte réelle Live.

**Attendu pour le testeur commerçant :** comprendre Free vs Premium sans obligation de payer.  
**Ne pas** promettre Shopify ni vidéos opérationnels.

---

## 9. Retour d’expérience

1. Une fois connecté, ouvrir **Vos retours** (`/retours`).
2. Choisir : problème, point apprécié, ou amélioration.
3. Envoyer un message court (sans mot de passe ni données clients).
4. Le retour est enregistré et lié au compte.

**Merci** — votre retour priorise les corrections avant l’ouverture plus large.
