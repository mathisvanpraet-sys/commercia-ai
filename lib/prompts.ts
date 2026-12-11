function postPrompt(network: string, fields: Record<string, string>) {
  return `Tu rédiges pour un commerce local, en français, avec un ton ${fields.style}.
Commerce : ${fields.commerce}
Sujet : ${fields.sujet}
Réseau : ${network}

Écris une seule publication prête à copier. Inclus une accroche, deux ou trois phrases, un appel à l'action et une ligne d'hashtags. Reste fidèle aux informations données. N'invente pas de prix ni d'adresse.`;
}

const prompts: Record<string, (fields: Record<string, string>) => string> = {
  instagram: (fields) => postPrompt("Instagram", fields),
  facebook: (fields) => postPrompt("Facebook", fields),
  publications: (fields) => `Tu rédiges pour un commerce local, en français, avec un ton ${fields.style}.
Commerce : ${fields.commerce}
Sujet : ${fields.sujet}
Réseau : ${fields.reseau}

Écris une seule publication prête à copier. Inclus une accroche, deux ou trois phrases, un appel à l'action et une ligne d'hashtags. N'ajoute pas de titre de section.`,

  descriptions: (fields) => `Tu rédiges une fiche produit en français, précise et élégante.
Commerce : ${fields.commerce}
Produit : ${fields.produit}
Détails : ${fields.details}
Destination : ${fields.canal}

Donne un titre court, puis un paragraphe de description, puis trois puces de caractéristiques. N'invente pas de prix.`,

  promotions: (fields) => `Tu prépares une promotion commerciale en français, claire et sans surenchère.
Commerce : ${fields.commerce}
Offre : ${fields.offre}
Durée : ${fields.duree}
Canal : ${fields.canal}

Donne un titre, une accroche d'une phrase, le texte de l'offre et une dernière ligne d'appel à l'action.`,

  tiktok: (fields) => `Tu proposes des idées de vidéos TikTok filmables dans un commerce, en français.
Commerce : ${fields.commerce}
Sujet : ${fields.sujet}
Durée : ${fields.duree}

Propose exactement 3 idées. Pour chacune : un titre, l'accroche des 3 premières secondes, le déroulé en 3 étapes, et le texte à afficher à l'écran.`,

  calendrier: (fields) => `Tu prépares un calendrier éditorial d'une semaine pour un commerce, en français.
Commerce : ${fields.commerce}
Activité : ${fields.activite}
Objectif : ${fields.objectif}

Réponds uniquement avec 7 lignes, une par jour, dans cet ordre et ce format exact :
Lundi | titre court | idée de publication en une phrase
Mardi | titre court | idée de publication en une phrase
Mercredi | titre court | idée de publication en une phrase
Jeudi | titre court | idée de publication en une phrase
Vendredi | titre court | idée de publication en une phrase
Samedi | titre court | idée de publication en une phrase
Dimanche | titre court | idée de publication en une phrase`,
};

export function buildPrompt(tool: string, fields: Record<string, string>) {
  const builder = prompts[tool];
  if (!builder) return null;
  return builder(fields);
}
