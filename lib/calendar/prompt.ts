import type { CalendarBrief } from "./types.ts";

export function buildCalendarPrompt(brief: CalendarBrief): string {
  const networks = brief.networks.length ? brief.networks.join(", ") : "Instagram, Facebook";
  return [
    "Tu es un planificateur marketing pour commerces français locaux.",
    "Génère un calendrier éditorial de EXACTEMENT 30 jours consécutifs.",
    `Date de début (jour 1): ${brief.startDate}.`,
    `Commerce: ${brief.companyName || "Commerce local"}.`,
    `Secteur: ${brief.sector}.`,
    `Clientèle: ${brief.audience || "non précisée"}.`,
    `Réseaux autorisés: ${networks}.`,
    `Objectifs: ${brief.goals || "visibilité et trafic magasin"}.`,
    `Fréquence souhaitée: ${brief.frequency || "mix raisonnable"}.`,
    `Promotions prévues (ne pas inventer d'autres): ${brief.promotions || "aucune précisée"}.`,
    `Événements fournis (ne pas inventer d'événements réels absents): ${brief.events || "aucun"}.`,
    "Varie les types: Produit, Promotion, Nouveauté, Service, Conseil, Coulisses, Témoignage, Jeu-concours, Événement, Saisonnier.",
    "Varie les réseaux parmi ceux autorisés. Évite 30 posts identiques.",
    "INTERDIT: inventer des % de réduction, dates promo ou caractéristiques produit non fournis.",
    "INTERDIT: prétendre publier automatiquement.",
    "Réponds UNIQUEMENT avec un JSON compact:",
    '{"posts":[{"dayIndex":1,"date":"YYYY-MM-DD","objective":"...","contentType":"Conseil","network":"Instagram","subject":"...","hook":"...","body":"...","hashtags":"#a #b","suggestedTime":"10:30","visualIdea":"...","cta":"..."}]}',
    "Exactement 30 objets dans posts, dayIndex 1..30, dates consécutives depuis la date de début.",
    "body: 2 à 5 phrases max. hashtags: 3 à 8.",
  ].join("\n");
}

export function buildCalendarAssistPrompt(input: {
  action: "improve" | "ideas" | "hashtags" | "audit";
  sector: string;
  text?: string;
  postsSummary?: string;
}) {
  if (input.action === "improve") {
    return [
      "Améliore ce texte de publication commerciale française.",
      `Secteur: ${input.sector}.`,
      "Corrige orthographe, clarifie, garde le sens. N'invente pas de prix ni dates.",
      'Réponds JSON: {"improved":"...","hashtags":"...","notes":"..."}',
      `Texte: """${(input.text ?? "").slice(0, 1200)}"""`,
    ].join("\n");
  }
  if (input.action === "hashtags") {
    return [
      `Propose 8 hashtags pertinents pour un commerce (${input.sector}).`,
      "Pas de marques tierces. JSON: {\"hashtags\":\"#a #b ...\"}",
      `Sujet: """${(input.text ?? "").slice(0, 400)}"""`,
    ].join("\n");
  }
  if (input.action === "ideas") {
    return [
      `Propose 5 idées de posts pour un ${input.sector}.`,
      "JSON: {\"ideas\":[{\"subject\":\"...\",\"contentType\":\"Conseil\",\"network\":\"Instagram\",\"hook\":\"...\"}]}",
      "N'invente pas de promotions chiffrées.",
    ].join("\n");
  }
  return [
    "Analyse ce planning marketing (résumé).",
    "Repère jours vides éventuels, similarités, déséquilibres de réseaux.",
    'JSON: {"advice":["..."],"emptyDays":[],"similarPairs":[]}',
    `Résumé: """${(input.postsSummary ?? "").slice(0, 3500)}"""`,
  ].join("\n");
}
