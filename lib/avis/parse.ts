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

/** Deterministic fallback when AI JSON fails — never invents facts beyond a cautious template. */
export function buildFallbackAvisResult(input: {
  review: string;
  companyName: string;
  rating: string;
  sensitive: boolean;
  sensitiveReasons: string[];
}) {
  const rating = Number(input.rating);
  const sentiment =
    Number.isFinite(rating) && rating >= 4
      ? ("positif" as const)
      : Number.isFinite(rating) && rating <= 2
        ? ("negatif" as const)
        : ("mitige" as const);

  const shop = input.companyName || "notre commerce";
  const analysis: AvisAnalysis = {
    sentiment,
    positives: sentiment === "negatif" ? [] : ["Le client a pris le temps de laisser un avis"],
    negatives: sentiment === "positif" ? [] : ["Des points d'amélioration sont mentionnés ou suggérés"],
    issue: sentiment === "negatif" ? "Mécontentement exprimé dans l'avis" : "",
    mainTopic: "Expérience client",
    urgency: input.sensitive ? "critique" : sentiment === "negatif" ? "moyenne" : "faible",
    recommendations: [
      "Répondre rapidement",
      "Rester factuel et ne rien inventer",
      input.sensitive
        ? "Faire vérifier la réponse par un responsable"
        : "Personnaliser avec un détail de l'avis",
    ],
    sensitive: input.sensitive,
    sensitiveReasons: input.sensitiveReasons,
    humanReviewRequired: input.sensitive,
  };

  const cautious = input.sensitive
    ? `Bonjour,\n\nMerci pour votre message. Votre retour nécessite une vérification attentive de notre côté. Nous vous invitons à nous contacter en privé afin d'échanger sereinement.\n\nCordialement,\n${shop}`
    : null;

  const responses: AvisResponseVariant[] = [
    {
      id: "professionnelle",
      label: "Réponse professionnelle",
      text:
        cautious ||
        (sentiment === "positif"
          ? `Bonjour,\n\nMerci beaucoup pour votre avis. Nous sommes ravis que votre expérience chez ${shop} vous ait satisfait(e). Au plaisir de vous accueillir à nouveau.\n\nCordialement,\nL'équipe ${shop}`
          : `Bonjour,\n\nMerci pour votre retour. Nous prenons note de vos remarques et souhaitons comprendre précisément votre expérience. N'hésitez pas à nous écrire en privé pour que nous puissions vous répondre utilement.\n\nCordialement,\nL'équipe ${shop}`),
    },
    {
      id: "chaleureuse",
      label: "Réponse chaleureuse",
      text:
        cautious ||
        (sentiment === "positif"
          ? `Bonjour,\n\nQuel plaisir de lire votre message ! Merci pour ces mots encourageants. Toute l'équipe de ${shop} vous dit à bientôt.\n\nAvec le sourire,\n${shop}`
          : `Bonjour,\n\nMerci d'avoir partagé votre ressenti. Cela nous aide à progresser. Si vous le souhaitez, écrivez-nous en privé : nous sommes à votre écoute.\n\nBien à vous,\n${shop}`),
    },
    {
      id: "courte",
      label: "Réponse courte et efficace",
      text:
        cautious ||
        (sentiment === "positif"
          ? `Merci pour votre avis ! Au plaisir de vous revoir chez ${shop}.`
          : `Merci pour votre retour. Contactez-nous en privé afin que nous puissions vous aider au mieux. — ${shop}`),
    },
  ];

  return { analysis, responses };
}
