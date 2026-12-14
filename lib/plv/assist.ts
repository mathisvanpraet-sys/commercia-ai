import type { PlvCopyTone, PlvFields } from "./types.ts";
import { computeDiscount } from "./pricing.ts";
import { validatePromotionDates } from "./dates.ts";

export function buildImprovePrompt(input: {
  text: string;
  tone: PlvCopyTone;
  fields: Pick<
    PlvFields,
    | "support"
    | "productName"
    | "description"
    | "priceOriginal"
    | "pricePromo"
    | "dateStart"
    | "dateEnd"
    | "storeName"
    | "adCopy"
  >;
}) {
  const discount = computeDiscount({
    priceOriginal: input.fields.priceOriginal,
    pricePromo: input.fields.pricePromo,
  });
  const dates = validatePromotionDates({
    dateStart: input.fields.dateStart,
    dateEnd: input.fields.dateEnd,
  });

  const locked = [
    input.fields.priceOriginal && `prix initial exact: ${input.fields.priceOriginal}`,
    input.fields.pricePromo && `prix promo exact: ${input.fields.pricePromo}`,
    discount.ok && `réduction calculée: ${discount.roundedLabel}`,
    dates.phrase && `dates exactes: ${dates.phrase}`,
  ]
    .filter(Boolean)
    .join(" ; ");

  return [
    "Tu es un rédacteur publicitaire pour commerces français.",
    `Ton demandé: ${input.tone}.`,
    `Support: ${input.fields.support}.`,
    `Produit: ${input.fields.productName || "non précisé"}.`,
    "Corrige l'orthographe, améliore la formulation, raccourcis si trop long,",
    "propose un texte principal amélioré et 3 slogans alternatifs.",
    "INTERDIT: inventer des caractéristiques produit absentes du brief.",
    "INTERDIT: modifier ou inventer prix, dates, pourcentages, conditions.",
    locked ? `Contraintes figées: ${locked}.` : "Aucun prix/date fourni.",
    "Réponds UNIQUEMENT en JSON compact:",
    '{"improved":"...","slogans":["...","...","..."],"notes":"courte note"}',
    `Texte à améliorer: """${input.text.slice(0, 800)}"""`,
  ].join("\n");
}

export function buildProposePrompt(input: {
  brief: string;
  fields: Partial<PlvFields>;
}) {
  const discount = computeDiscount({
    priceOriginal: input.fields.priceOriginal ?? "",
    pricePromo: input.fields.pricePromo ?? "",
  });
  const dates = validatePromotionDates({
    dateStart: input.fields.dateStart ?? "",
    dateEnd: input.fields.dateEnd ?? "",
  });

  return [
    "Tu es un assistant de création d'affiches PLV pour commerces français.",
    "À partir du brief et des infos fournies, propose une affiche complète.",
    "N'invente AUCUNE caractéristique produit absente du brief.",
    "Conserve exactement les prix, dates et conditions fournis.",
    discount.ok ? `Réduction exacte à utiliser: ${discount.roundedLabel}.` : "",
    dates.phrase ? `Dates exactes: ${dates.phrase}.` : "",
    `Brief: """${input.brief.slice(0, 900)}"""`,
    `Infos déjà saisies: ${JSON.stringify({
      productName: input.fields.productName ?? "",
      priceOriginal: input.fields.priceOriginal ?? "",
      pricePromo: input.fields.pricePromo ?? "",
      dateStart: input.fields.dateStart ?? "",
      dateEnd: input.fields.dateEnd ?? "",
      storeName: input.fields.storeName ?? "",
      support: input.fields.support ?? "",
      style: input.fields.style ?? "",
    })}`,
    "Réponds UNIQUEMENT en JSON compact:",
    '{"title":"...","slogan":"...","hook":"...","adCopy":"...","description":"...","style":"Moderne|Élégant|Minimaliste|Premium|Coloré|Commercial|Festif|Professionnel|Luxe|Naturel|Vintage","primaryColor":"#112233","secondaryColor":"#aabbcc","mood":"...","composition":"hero-center|top-banner|bottom-price|label-compact|split-promo"}',
  ]
    .filter(Boolean)
    .join("\n");
}

export function parseImproveResponse(raw: string): {
  improved: string;
  slogans: string[];
  notes: string;
} | null {
  try {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]) as {
      improved?: unknown;
      slogans?: unknown;
      notes?: unknown;
    };
    if (typeof parsed.improved !== "string" || !parsed.improved.trim()) return null;
    const slogans = Array.isArray(parsed.slogans)
      ? parsed.slogans.filter((item): item is string => typeof item === "string" && item.trim().length > 0).slice(0, 5)
      : [];
    return {
      improved: parsed.improved.trim().slice(0, 500),
      slogans,
      notes: typeof parsed.notes === "string" ? parsed.notes.slice(0, 240) : "",
    };
  } catch {
    return null;
  }
}

export function parseProposeResponse(raw: string): {
  title: string;
  slogan: string;
  hook: string;
  adCopy: string;
  description: string;
  style: string;
  primaryColor: string;
  secondaryColor: string;
  mood: string;
  composition: string;
} | null {
  try {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]) as Record<string, unknown>;
    const str = (key: string, max: number) =>
      typeof parsed[key] === "string" ? String(parsed[key]).trim().slice(0, max) : "";
    const title = str("title", 120);
    if (!title) return null;
    return {
      title,
      slogan: str("slogan", 160),
      hook: str("hook", 160),
      adCopy: str("adCopy", 400) || str("slogan", 160),
      description: str("description", 400),
      style: str("style", 40),
      primaryColor: str("primaryColor", 20),
      secondaryColor: str("secondaryColor", 20),
      mood: str("mood", 120),
      composition: str("composition", 32),
    };
  } catch {
    return null;
  }
}

/** Ensures AI output did not rewrite locked commercial facts. */
export function assertCommercialFactsPreserved(input: {
  sourceText: string;
  improvedText: string;
  priceOriginal: string;
  pricePromo: string;
  dateStart: string;
  dateEnd: string;
}): string | null {
  const facts = [input.priceOriginal, input.pricePromo, input.dateStart, input.dateEnd]
    .map((value) => value.trim())
    .filter(Boolean);

  for (const fact of facts) {
    const inSource = input.sourceText.includes(fact);
    if (!inSource) continue;
    if (!input.improvedText.includes(fact)) {
      return `La proposition IA a modifié une donnée commerciale figée (${fact}).`;
    }
  }
  return null;
}
