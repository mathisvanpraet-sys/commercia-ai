import {
  analyzeReviewText,
  buildContextualResponses,
  enrichAnalysisWithHeuristics,
  responsesLookGeneric,
} from "./analyze.ts";
import type {
  AvisAnalysis,
  AvisResponseVariant,
  AvisSentiment,
  AvisUrgency,
} from "./types.ts";

function scrub(value: unknown, max: number) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001F]/g, " ").trim().slice(0, max);
}

function asStringArray(value: unknown, maxItems: number, maxLen: number) {
  if (!Array.isArray(value)) return [] as string[];
  return value
    .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    .slice(0, maxItems)
    .map((item) => item.trim().slice(0, maxLen));
}

function normalizeSentiment(value: unknown): AvisSentiment {
  const raw = scrub(value, 20).toLowerCase();
  if (raw === "positif" || raw === "positive") return "positif";
  if (raw === "negatif" || raw === "négatif" || raw === "negative") return "negatif";
  return "mitige";
}

function normalizeUrgency(value: unknown): AvisUrgency {
  const raw = scrub(value, 20).toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  if (raw === "critique") return "critique";
  if (raw === "elevee" || raw === "haute") return "elevee";
  if (raw === "moyenne") return "moyenne";
  return "faible";
}

export function parseAvisGenerateResponse(raw: string): {
  analysis: AvisAnalysis;
  responses: AvisResponseVariant[];
} | null {
  try {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]) as {
      analysis?: Record<string, unknown>;
      responses?: unknown;
    };
    if (!parsed.analysis || !Array.isArray(parsed.responses) || parsed.responses.length < 3) {
      return null;
    }

    const analysis: AvisAnalysis = {
      sentiment: normalizeSentiment(parsed.analysis.sentiment),
      positives: asStringArray(parsed.analysis.positives, 6, 180),
      negatives: asStringArray(parsed.analysis.negatives, 6, 180),
      issue: scrub(parsed.analysis.issue, 300),
      mainTopic: scrub(parsed.analysis.mainTopic, 160),
      urgency: normalizeUrgency(parsed.analysis.urgency),
      recommendations: asStringArray(parsed.analysis.recommendations, 6, 220),
      sensitive: Boolean(parsed.analysis.sensitive),
      sensitiveReasons: asStringArray(parsed.analysis.sensitiveReasons, 6, 160),
      humanReviewRequired: Boolean(parsed.analysis.humanReviewRequired),
    };

    const labels = {
      professionnelle: "Réponse professionnelle",
      chaleureuse: "Réponse chaleureuse",
      courte: "Réponse courte et efficace",
    } as const;

    const responses: AvisResponseVariant[] = [];
    for (const id of ["professionnelle", "chaleureuse", "courte"] as const) {
      const found = parsed.responses.find(
        (item) => item && typeof item === "object" && (item as { id?: string }).id === id,
      ) as { text?: unknown; label?: unknown } | undefined;
      const text = scrub(found?.text, 2500);
      if (!text) return null;
      responses.push({
        id,
        label: scrub(found?.label, 80) || labels[id],
        text,
      });
    }

    return { analysis, responses };
  } catch {
    return null;
  }
}

export function parseAssistImproved(raw: string): { improved: string; notes: string } | null {
  try {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]) as { improved?: unknown; notes?: unknown };
    const improved = scrub(parsed.improved, 2500);
    if (!improved) return null;
    return { improved, notes: scrub(parsed.notes, 240) };
  } catch {
    return null;
  }
}

/**
 * Grounded fallback / demo result: extracts real signals from the review text
 * and builds three distinct contextual replies. Never invents facts.
 */
export function buildFallbackAvisResult(input: {
  review: string;
  companyName: string;
  rating: string;
  customerName?: string;
  sensitive: boolean;
  sensitiveReasons: string[];
}) {
  const analysis = analyzeReviewText({
    review: input.review,
    rating: input.rating,
    sensitive: input.sensitive,
    sensitiveReasons: input.sensitiveReasons,
  });
  const responses = buildContextualResponses({
    review: input.review,
    companyName: input.companyName,
    customerName: input.customerName,
    analysis,
  });
  return { analysis, responses };
}

/** Apply heuristic enrichment + optional reply rebuild when AI output is incomplete/generic. */
export function finalizeAvisGeneration(input: {
  review: string;
  companyName: string;
  rating: string;
  customerName?: string;
  analysis: AvisAnalysis;
  responses: AvisResponseVariant[];
}) {
  const analysis = enrichAnalysisWithHeuristics(input.review, input.analysis, input.rating);
  const responses =
    responsesLookGeneric(input.responses, analysis)
      ? buildContextualResponses({
          review: input.review,
          companyName: input.companyName,
          customerName: input.customerName,
          analysis,
        })
      : input.responses;
  return { analysis, responses };
}
