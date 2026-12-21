function shopLine(fields: Record<string, string>) {
  return `Commerce : ${fields.commerce}`;
}

/** Guidance métier à partir des champs fournis — n'invente aucun détail absent. */
export function merchantSectorGuide(fields: Record<string, string>) {
  const haystack = [
    fields.commerce,
    fields.sujet,
    fields.produit,
    fields.details,
    fields.offre,
    fields.activite,
    fields.besoin,
  ]
    .filter(Boolean)
    .join(" ");

  if (/boulanger|pâtiss|viennois|fourn[ée]e|pain\b/i.test(haystack)) {
    return "Métier détecté : boulangerie / pâtisserie. Vocabulaire du fournil (fournée, croûte, viennoiserie). Mettez en avant fraîcheur du jour et passage en boutique. N'inventez ni horaires, ni prix, ni labels (bio, fait maison) absents des champs.";
  }
  if (/restaurant|bistrot|brasserie|traiteur|menu du jour|plat du jour|café\b/i.test(haystack)) {
    return "Métier détecté : restauration. Parlez d'accueil, de plat et d'envie de venir. N'inventez ni carte, ni allergènes, ni horaires, ni réservation obligatoire si ce n'est pas fourni.";
  }
  if (/coiff|salon|barbier|coloration|coupe\b/i.test(haystack)) {
    return "Métier détecté : salon de coiffure. Parlez de prestation, de conseil et de rendez-vous seulement si le sujet le suggère. N'inventez ni tarif, ni durée, ni marque de produit.";
  }
  if (/épicerie|primeur|fromager|boucher|charcut|alimentaire|marché|panier/i.test(haystack)) {
    return "Métier détecté : commerce alimentaire. Insistez sur le produit, la saison et le conseil au comptoir. N'inventez ni provenance, ni prix, ni certification.";
  }
  if (/boutique|magasin|prêt-à-porter|commerce|indépendant|vitrine/i.test(haystack)) {
    return "Métier détecté : magasin indépendant. Ton de commerçant de quartier : concret, accueillant, invitation à passer. N'inventez ni stock, ni prix, ni adresse.";
  }
  return "Commerce indépendant français. Restez concret, local et fidèle uniquement aux informations fournies. N'inventez ni prix, ni adresse, ni horaires, ni avis clients.";
}

function withSector(fields: Record<string, string>, body: string) {
  return `${body}

${merchantSectorGuide(fields)}
Langage simple, compréhensible par un commerçant sans formation marketing.`;
}

const prompts: Record<string, (fields: Record<string, string>) => string> = {
  instagram: (fields) =>
    withSector(
      fields,
      `Tu es un rédacteur social media senior pour commerces indépendants français.
${shopLine(fields)}
Sujet : ${fields.sujet}
Ton : ${fields.style}
Réseau : Instagram

Rédige UNE publication Instagram prête à coller.
Contraintes :
- Accroche forte dès la première ligne (max 12 mots), spécifique au sujet (pas de formule bateau).
- 2 à 4 phrases courtes, rythme mobile, vocabulaire concret du commerce.
- Un bénéfice client clair + un appel à l'action unique (venir, écrire, réserver, découvrir).
- Une ligne finale de 4 à 8 hashtags (mix local + thématique), sans spam ni hashtags génériques vides.
- Français naturel, 0 à 3 emojis max, aucune répétition de tournures marketing creuses.
- N'invente aucun prix, adresse, date précise, stock ni avis client.
Réponds uniquement avec le texte du post, sans titre de section.`,
    ),

  facebook: (fields) =>
    withSector(
      fields,
      `Tu es un rédacteur social media senior pour commerces indépendants français.
${shopLine(fields)}
Sujet : ${fields.sujet}
Ton : ${fields.style}
Réseau : Facebook

Rédige UNE publication Facebook prête à coller.
Contraintes :
- Ton conversationnel, un peu plus long qu'Instagram (4 à 7 phrases), ancré dans le sujet fourni.
- Commence par le bénéfice pour le client local, jamais par un hashtag.
- Une invitation claire et unique à venir / écrire / partager.
- 0 à 3 hashtags utiles maximum.
- Français clair, chaleureux, sans jargon ni phrases génériques interchangeables.
- N'invente aucun prix, adresse ni engagement non fourni.
Réponds uniquement avec le texte du post.`,
    ),

  publications: (fields) =>
    withSector(
      fields,
      `Tu rédiges pour un commerce local, en français, ton ${fields.style}.
${shopLine(fields)}
Sujet : ${fields.sujet}
Réseau : ${fields.reseau}

Écris une seule publication prête à copier, adaptée à ${fields.reseau}.
Inclus accroche, corps, appel à l'action et hashtags adaptés au réseau.
N'invente pas de prix ni d'adresse. Pas de titre de section.`,
    ),

  descriptions: (fields) =>
    withSector(
      fields,
      `Tu rédiges une fiche produit commerciale en français.
${shopLine(fields)}
Produit : ${fields.produit}
Détails fournis : ${fields.details}
Canal de publication : ${fields.canal}

Produis exactement cette structure :
1) Titre court (une ligne)
2) Paragraphe de description convaincante (4 à 6 phrases) qui met en avant usage, bénéfices et confiance
3) Trois puces de caractéristiques concrètes tirées des détails fournis
4) Une courte phrase de clôture adaptée à ${fields.canal}

Règles : ne pas inventer de prix, matières ou certifications absentes des détails. Rester fidèle au type de commerce.`,
    ),

  promotions: (fields) =>
    withSector(
      fields,
      `Tu conçois une promotion commerciale pour un commerce indépendant.
${shopLine(fields)}
Offre : ${fields.offre}
Durée : ${fields.duree}
Canal : ${fields.canal}

Produis exactement :
1) Titre d'offre (max 8 mots)
2) Accroche d'une phrase
3) Texte publicitaire de l'offre (3 à 5 phrases) : qui est concerné, ce qui est offert, jusqu'à quand
4) Appel à l'action adapté à ${fields.canal}
5) Une variante courte (une ligne) pour vitrine ou story

Règles : clarté, honnêteté, pas de surenchère. N'ajoute aucune condition légale inventée. N'invente pas de pourcentage s'il n'est pas dans l'offre.`,
    ),

  tiktok: (fields) =>
    withSector(
      fields,
      `Tu es un créateur de contenus short-form pour commerces locaux.
${shopLine(fields)}
Sujet : ${fields.sujet}
Durée cible : ${fields.duree}

Propose exactement 3 idées de vidéos TikTok filmables en boutique ou atelier.
Pour chaque idée, utilise ce format :
### Idée N — Titre
Accroche (0-3 s) : ...
Scènes : 1) ... 2) ... 3) ...
Texte à l'écran : ...
Script oral (approx.) : ...
Pourquoi ça marche : une phrase

Règles : réaliste sans matériel pro, sans musique copyright obligatoire, sans inventer de promotions chiffrées.`,
    ),

  calendrier: (fields) =>
    withSector(
      fields,
      `Tu prépares un calendrier marketing d'une semaine pour un commerce.
${shopLine(fields)}
Activité : ${fields.activite}
Objectif de la semaine : ${fields.objectif}

Réponds UNIQUEMENT avec 7 lignes, une par jour, format exact :
Lundi | titre court | idée de publication en une phrase + canal suggéré
Mardi | titre court | idée de publication en une phrase + canal suggéré
Mercredi | titre court | idée de publication en une phrase + canal suggéré
Jeudi | titre court | idée de publication en une phrase + canal suggéré
Vendredi | titre court | idée de publication en une phrase + canal suggéré
Samedi | titre court | idée de publication en une phrase + canal suggéré
Dimanche | titre court | idée de publication en une phrase + canal suggéré

Les thèmes doivent servir l'objectif « ${fields.objectif} », varier les formats (coulisses, produit, preuve sociale, offre douce, invitation), et rester réalistes pour ${fields.activite}.`,
    ),

  assistant: (fields) =>
    withSector(
      fields,
      `Tu es un conseiller marketing pour commerces indépendants français.
${shopLine(fields)}
Type d'activité : ${fields.activite}
Objectif principal : ${fields.objectif}
Contexte / besoin : ${fields.besoin}
Budget temps estimé : ${fields.temps}

Produis un plan d'action concret, en français, structuré ainsi :
## Diagnostic
2 à 4 phrases sur la situation et les priorités.
## Stratégie sur 30 jours
3 axes prioritaires maximum.
## Actions concrètes cette semaine
5 actions numérotées, chacune avec canal, fréquence et résultat attendu.
## Idées de contenus
4 idées prêtes à produire (titre + angle en une phrase).
## Mesure
3 indicateurs simples à suivre sans outil complexe.

Règles : concret, réaliste pour un commerçant seul, sans jargon inutile, sans inventer de budget chiffré ni de résultats garantis.`,
    ),
};

export function buildPrompt(tool: string, fields: Record<string, string>) {
  const builder = prompts[tool];
  if (!builder) return null;
  const base = builder(fields);
  const context = fields.__establishment_context?.trim();
  if (!context) return base;
  return `${base}

Contexte établissement (vérifié côté serveur — respectez-le, n'inventez rien d'absent) :
${context}
Si l'utilisateur a fourni des champs différents pour le commerce ou le ton, privilégiez les champs du formulaire.`;
}
