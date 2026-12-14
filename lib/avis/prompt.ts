import type { AvisAssistAction, AvisInput } from "./types.ts";

export function buildAvisGeneratePrompt(input: AvisInput, sensitiveReasons: string[]) {
  return [
    "Tu aides un commerce français à analyser un avis client et à préparer des réponses.",
    "RÈGLES ABSOLUES:",
    "- N'invente AUCUNE information absente de l'avis ou du contexte fourni.",
    "- Si un point positif est présent, même dans un avis négatif, il DOIT apparaître dans positives.",
    "- Si un point négatif est présent, même dans un avis positif, il DOIT apparaître dans negatives.",
    "- Un avis avec compliments ET critiques = sentiment mitigé.",
    "- Un avis très court: analyse concise, sans détails artificiels.",
    "- N'invente PAS de remboursement, compensation, faute établie, ni engagement déjà tenu.",
    "- Ne divulgue pas de données personnelles.",
    "- Les 3 réponses doivent être réellement différentes (professionnelle / chaleureuse / courte).",
    "- Chaque réponse reprend les éléments concrets de l'avis (qualité, retard, accueil, prix…).",
    "- Excuses adaptées si critique; invitation au contact privé si utile; jamais de solution inventée.",
    `Commerce: ${input.companyName || "non précisé"}.`,
    `Secteur: ${input.sector || "non précisé"}.`,
    `Client: ${input.customerName || "non nommé"}.`,
    `Note: ${input.rating || "non fournie"} / 5.`,
    `Plateforme: ${input.platform || "Autre"}.`,
    `Ton préféré: ${input.tone || "Professionnel"}.`,
    `Contexte commerçant: ${input.context || "aucun"}.`,
    "Personnalisation commerce:",
    `- Signe chaque réponse avec le nom du commerce lorsqu'il est fourni (« ${input.companyName || "l'équipe"} »).`,
    "- Adapte le vocabulaire au secteur sans inventer de services.",
    "- Les 3 variantes restent distinctes: professionnelle (posée), chaleureuse (humaine), courte/concise (efficace, 2-4 phrases).",
    sensitiveReasons.length
      ? `ALERTE situations sensibles: ${sensitiveReasons.join(" ; ")}. humanReviewRequired=true. Formulations prudentes, non catégoriques, pas d'aveu de faute inventée.`
      : "Pas d'alerte sensible automatique.",
    "Exemple de raisonnement (ne pas copier tel quel):",
    'Avis: "déçu, livraison en retard, personne ne m\'a prévenu, produit de bonne qualité" → sentiment mitigé; positives=["Bonne qualité du produit"]; negatives=["Retard de livraison","Manque d\'information"]; mainTopic=livraison.',
    "Réponds UNIQUEMENT en JSON compact:",
    JSON.stringify({
      analysis: {
        sentiment: "positif|mitige|negatif",
        positives: ["points positifs EXPLICITES uniquement, [] si aucun"],
        negatives: ["points négatifs EXPLICITES uniquement, [] si aucun"],
        issue: "problème principal ou chaîne vide",
        mainTopic: "livraison|accueil|qualité|prix|service client|disponibilité|expérience générale",
        urgency: "faible|moyenne|elevee|critique",
        recommendations: ["actions concrètes liées au problème"],
        sensitive: false,
        sensitiveReasons: [] as string[],
        humanReviewRequired: false,
      },
      responses: [
        { id: "professionnelle", label: "Réponse professionnelle", text: "..." },
        { id: "chaleureuse", label: "Réponse chaleureuse", text: "..." },
        { id: "courte", label: "Réponse courte et efficace", text: "..." },
      ],
    }),
    `Avis client: """${input.review.slice(0, 3500)}"""`,
  ].join("\n");
}

const ASSIST_INSTRUCTIONS: Record<AvisAssistAction, string> = {
  improve: "Améliore fluidité, clarté et naturalité sans changer le sens.",
  correct: "Corrige orthographe, grammaire et ponctuation. Évite les répétitions.",
  shorten: "Raccourcis clairement tout en gardant politesse et utilité.",
  warmer: "Rends la réponse plus chaleureuse et humaine, sans familiarité excessive.",
  more_professional: "Rends la réponse plus professionnelle et posée.",
  dedupe: "Élimine les répétitions et redondances.",
  adapt_sector: "Adapte légèrement le vocabulaire au secteur indiqué, sans inventer de faits.",
  regenerate: "Propose une nouvelle formulation différente, même intention.",
  translate: "Traduis en conservant le sens et le ton.",
};

export function buildAvisAssistPrompt(input: {
  action: AvisAssistAction;
  draft: string;
  review: string;
  sector: string;
  language?: string;
  sensitiveReasons?: string[];
}) {
  const lang = input.language || "anglais";
  return [
    "Tu améliores une réponse à un avis client pour un commerce français.",
    "N'invente pas de faits, prix, remboursements ou excuses non justifiées.",
    "Ne divulgue aucune donnée personnelle.",
    "Garde les éléments concrets déjà présents dans la réponse (qualité, retard, etc.).",
    `Action: ${input.action}. ${ASSIST_INSTRUCTIONS[input.action]}`,
    input.action === "translate" ? `Langue cible: ${lang}.` : "",
    `Secteur: ${input.sector || "commerce"}.`,
    input.sensitiveReasons?.length
      ? `Situation sensible possible: ${input.sensitiveReasons.join(" ; ")}. Reste prudent.`
      : "",
    `Avis d'origine: """${input.review.slice(0, 1200)}"""`,
    `Réponse actuelle: """${input.draft.slice(0, 2000)}"""`,
    'Réponds UNIQUEMENT en JSON: {"improved":"...","notes":"..."}',
  ]
    .filter(Boolean)
    .join("\n");
}
