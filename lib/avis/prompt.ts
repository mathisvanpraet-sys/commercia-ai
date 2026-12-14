import type { AvisAssistAction, AvisInput } from "./types.ts";

export function buildAvisGeneratePrompt(input: AvisInput, sensitiveReasons: string[]) {
  return [
    "Tu aides un commerce français à analyser un avis client et à préparer des réponses.",
    "N'invente AUCUNE information absente de l'avis ou du contexte fourni.",
    "N'invente PAS de remboursement, compensation, faute établie, ni engagement déjà tenu.",
    "Ne divulgue pas de données personnelles.",
    `Commerce: ${input.companyName || "non précisé"}.`,
    `Secteur: ${input.sector || "non précisé"}.`,
    `Client: ${input.customerName || "non nommé"}.`,
    `Note: ${input.rating || "non fournie"} / 5.`,
    `Plateforme: ${input.platform || "Autre"}.`,
    `Ton préféré: ${input.tone || "Professionnel"}.`,
    `Contexte commerçant: ${input.context || "aucun"}.`,
    sensitiveReasons.length
      ? `ALERTE situations sensibles détectées: ${sensitiveReasons.join(" ; ")}. humanReviewRequired=true. Propose des formulations prudentes, non catégoriques.`
      : "Pas d'alerte sensible automatique.",
    "Réponds UNIQUEMENT en JSON compact:",
    JSON.stringify({
      analysis: {
        sentiment: "positif|mitige|negatif",
        positives: ["..."],
        negatives: ["..."],
        issue: "...",
        mainTopic: "...",
        urgency: "faible|moyenne|elevee|critique",
        recommendations: ["..."],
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
