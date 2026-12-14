import type {
  AvisAnalysis,
  AvisResponseVariant,
  AvisSentiment,
  AvisUrgency,
} from "./types.ts";

export type AvisTopic =
  | "livraison"
  | "accueil"
  | "qualité"
  | "prix"
  | "service client"
  | "disponibilité"
  | "propreté"
  | "attente"
  | "expérience générale";

type Signal = {
  label: string;
  topic: AvisTopic;
  weight: number;
};

/** JS \\b is ASCII-only — accents break French matches. Match on folded text instead. */
function foldFr(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

const CONTRAST =
  /(^|[^a-z0-9])(cependant|toutefois|neanmoins|mais|par contre|en revanche|malgre|sauf que|dommage que)([^a-z0-9]|$)/i;

/** Patterns run against foldFr(review) — write them without accents. */
const POSITIVE_PATTERNS: Array<{ topic: AvisTopic; label: string; pattern: RegExp; weight: number }> = [
  {
    topic: "qualité",
    label: "Bonne qualité du produit",
    pattern:
      /(de bonne qualite|bonne qualite|qualite (est )?(excellente|au rendez[- ]vous|top)|produit(s)?.{0,40}(bonne qualite|de qualite)|excellent produit|produits? de qualite)/,
    weight: 2,
  },
  {
    topic: "qualité",
    label: "Produits appréciés",
    pattern:
      /(delicieux|exquis|frais|fait maison|savoureux|(tres )?bon(ne)?s? produits?|produits? (excellents?|top|parfaits?))/,
    weight: 2,
  },
  {
    topic: "accueil",
    label: "Accueil apprécié",
    pattern:
      /(accueil (excellent|parfait|chaleureux|sympathique|agreable)|tres bon accueil|personnel (tres )?(sympathique|agreable|souriant|aimable|attentionne))/,
    weight: 2,
  },
  {
    topic: "accueil",
    label: "Équipe sympathique",
    pattern: /(equipe|vendeur|vendeuse|staff).{0,20}(sympathique|agreable|souriante|professionnelle)/,
    weight: 2,
  },
  {
    topic: "expérience générale",
    label: "Expérience globalement positive",
    pattern:
      /(excellent magasin|tres bon(ne)? (magasin|boutique|experience|commerce)|je (reviendrai|recommande)|au top|parfait|formidable|genial)/,
    weight: 2,
  },
  {
    topic: "service client",
    label: "Service client apprécié",
    pattern: /(service (client )?(excellent|impeccable|reactif|rapide)|bien conseille)/,
    weight: 2,
  },
  {
    topic: "livraison",
    label: "Livraison satisfaisante",
    pattern: /(livraison (rapide|ponctuelle|impeccable|parfait)|recu (rapidement|a temps))/,
    weight: 2,
  },
  {
    topic: "prix",
    label: "Bon rapport qualité-prix",
    pattern: /(bon rapport qualite[- ]prix|prix (corrects?|raisonnables?|abordables?)|pas cher)/,
    weight: 1,
  },
  {
    topic: "propreté",
    label: "Lieu propre / soigné",
    pattern: /(propre|proprete|soigne|nickel)/,
    weight: 1,
  },
];

const NEGATIVE_PATTERNS: Array<{ topic: AvisTopic; label: string; pattern: RegExp; weight: number }> = [
  {
    topic: "livraison",
    label: "Retard de livraison",
    pattern:
      /(retard|en retard|trop long(ue)?|delai(s)? (trop )?(long|important)|livraison.{0,40}(retard|long|lente))/,
    weight: 3,
  },
  {
    topic: "livraison",
    label: "Manque d'information sur la livraison",
    pattern:
      /(personne ne m['’ ]a preven|pas (ete )?prevenu|aucune (info|information|nouvelle)|pas (d['’])?info|sans (nouvelle|prevenir)|manque (d['’])?(info|communication|suivi))/,
    weight: 3,
  },
  {
    topic: "accueil",
    label: "Accueil jugé mauvais",
    pattern:
      /((tres )?mauvais accueil|accueil (deplorable|froid|execrable)|personnel (desagreable|impoli|froid|agressif))/,
    weight: 3,
  },
  {
    topic: "attente",
    label: "Temps d'attente trop long",
    pattern: /(attente (interminable|trop longue)|trop d['’]attente|file d['’]attente|longue attente)/,
    weight: 2,
  },
  {
    topic: "service client",
    label: "Service client insatisfaisant",
    pattern:
      /(service (client )?(nul|mediocre|decevant|inexistant)|pas (de )?reponse|jamais (rappele|repondu))/,
    weight: 2,
  },
  {
    topic: "prix",
    label: "Prix jugé trop élevé",
    pattern: /(prix.{0,40}(eleve|chers?|sales?)|trop cher|dommage que le prix)/,
    weight: 2,
  },
  {
    topic: "qualité",
    label: "Qualité jugée insuffisante",
    pattern:
      /(mauvaise qualite|qualite (mediocre|decevante)|produit (defectueux|abime|casse|pas a la hauteur))/,
    weight: 3,
  },
  {
    topic: "disponibilité",
    label: "Problème de disponibilité",
    pattern: /(rupture|pas (en )?stock|indisponible|manque (de )?(stock|choix))/,
    weight: 2,
  },
  {
    topic: "expérience générale",
    label: "Déception exprimée",
    pattern:
      /(tres decu|decu(e)?|decevant|pas terrible|a eviter|ne recommande pas|horrifie|scandaleux)/,
    weight: 2,
  },
  {
    topic: "propreté",
    label: "Propreté critiquée",
    pattern: /(sale|salete|crasse|hygiene)/,
    weight: 3,
  },
];

const TOPIC_KEYWORDS: Array<{ topic: AvisTopic; pattern: RegExp }> = [
  { topic: "livraison", pattern: /(livraison|livre|colis|commande|expedition|retard)/ },
  { topic: "accueil", pattern: /(accueil|personnel|vendeur|vendeuse|equipe|staff)/ },
  { topic: "qualité", pattern: /(qualite|produit|article|gout|frais)/ },
  { topic: "prix", pattern: /(prix|cher|tarif|cout|euros?)/ },
  { topic: "service client", pattern: /(service client|sav|reclamation|assistance)/ },
  { topic: "disponibilité", pattern: /(stock|disponib|rupture)/ },
  { topic: "attente", pattern: /(attente|file|queue)/ },
  { topic: "propreté", pattern: /(propre|proprete|hygiene|sale)/ },
];

function collectSignals(
  foldedReview: string,
  patterns: Array<{ topic: AvisTopic; label: string; pattern: RegExp; weight: number }>,
): Signal[] {
  const found: Signal[] = [];
  for (const item of patterns) {
    if (item.pattern.test(foldedReview)) {
      found.push({ label: item.label, topic: item.topic, weight: item.weight });
    }
  }
  return found;
}

function uniqueLabels(signals: Signal[]) {
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const signal of signals) {
    if (seen.has(signal.label)) continue;
    seen.add(signal.label);
    labels.push(signal.label);
  }
  return labels;
}

function mergeUniqueLabels(primary: string[], secondary: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const label of [...primary, ...secondary]) {
    const key = label.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(label.trim());
  }
  return out.slice(0, 6);
}

function scoreSignals(signals: Signal[]) {
  return signals.reduce((sum, item) => sum + item.weight, 0);
}

function detectMainTopic(foldedReview: string, positives: Signal[], negatives: Signal[]): AvisTopic {
  const weighted = new Map<AvisTopic, number>();
  for (const signal of [...positives, ...negatives]) {
    weighted.set(signal.topic, (weighted.get(signal.topic) ?? 0) + signal.weight + 1);
  }
  for (const item of TOPIC_KEYWORDS) {
    if (item.pattern.test(foldedReview)) {
      weighted.set(item.topic, (weighted.get(item.topic) ?? 0) + 1);
    }
  }
  // Prefer strongest negative topic when dissatisfaction dominates
  if (negatives.length && scoreSignals(negatives) >= scoreSignals(positives)) {
    const negTopics = new Map<AvisTopic, number>();
    for (const signal of negatives) {
      if (signal.topic === "expérience générale") continue;
      negTopics.set(signal.topic, (negTopics.get(signal.topic) ?? 0) + signal.weight);
    }
    let bestNeg: AvisTopic | null = null;
    let bestNegScore = 0;
    for (const [topic, score] of negTopics) {
      if (score > bestNegScore) {
        bestNeg = topic;
        bestNegScore = score;
      }
    }
    if (bestNeg) return bestNeg;
  }

  let best: AvisTopic = "expérience générale";
  let bestScore = 0;
  for (const [topic, score] of weighted) {
    if (score > bestScore) {
      best = topic;
      bestScore = score;
    }
  }
  return best;
}

function resolveSentiment(input: {
  review: string;
  rating: string;
  positiveScore: number;
  negativeScore: number;
  hasContrast: boolean;
  shortReview: boolean;
}): AvisSentiment {
  const rating = Number(String(input.rating).replace(",", "."));
  const hasRating = Number.isFinite(rating) && rating >= 1 && rating <= 5;

  if (input.positiveScore > 0 && input.negativeScore > 0) return "mitige";
  if (input.hasContrast && (input.positiveScore > 0 || input.negativeScore > 0)) {
    if (input.positiveScore > 0 && input.negativeScore > 0) return "mitige";
  }

  if (input.negativeScore > 0 && input.positiveScore === 0) {
    if (hasRating && rating >= 4) return "mitige";
    return "negatif";
  }
  if (input.positiveScore > 0 && input.negativeScore === 0) {
    if (hasRating && rating <= 2) return "mitige";
    // small critique patterns already counted as negative; pure positive
    return "positif";
  }

  if (hasRating) {
    if (rating >= 4) return "positif";
    if (rating <= 2) return "negatif";
    return "mitige";
  }

  if (input.shortReview) {
    const folded = foldFr(input.review);
    if (/(pas terrible|nul|mauvais|decu)/.test(folded)) return "negatif";
    if (/(super|parfait|excellent|top|genial)/.test(folded)) return "positif";
  }

  return "mitige";
}

function buildIssue(negatives: Signal[], sentiment: AvisSentiment): string {
  if (!negatives.length) {
    return sentiment === "negatif" ? "Mécontentement exprimé sans détail précis" : "";
  }
  const concrete = negatives.filter((item) => item.topic !== "expérience générale");
  if (concrete.length >= 2) {
    return `${concrete[0].label} et ${lowerFirst(concrete[1].label)}`;
  }
  return concrete[0]?.label || negatives[0].label;
}

function buildRecommendations(input: {
  sentiment: AvisSentiment;
  mainTopic: AvisTopic;
  positives: string[];
  negatives: string[];
  sensitive: boolean;
  shortReview: boolean;
}): string[] {
  if (input.sensitive) {
    return [
      "Faire vérifier la réponse par un responsable avant publication",
      "Proposer un échange privé sans engagement de compensation",
      "Rester factuel et ne rien inventer",
    ];
  }
  if (input.shortReview) {
    return [
      "Demander poliment un complément d'information en privé",
      "Rester bref et ouvert au dialogue",
      "Ne pas inventer de cause ni de solution",
    ];
  }
  const tips: string[] = [];
  if (input.sentiment === "positif") {
    tips.push("Remercier en reprenant un détail positif mentionné");
    tips.push("Encourager une nouvelle visite sans insister");
  } else if (input.sentiment === "mitige") {
    tips.push("Remercier pour le retour et reconnaître les points positifs");
    tips.push("Traiter clairement les critiques sans les minimiser");
  } else {
    tips.push("Reconnaître le ressenti et présenter des excuses adaptées");
    tips.push("Proposer un échange privé pour clarifier la situation");
  }

  if (input.mainTopic === "livraison") {
    tips.push("Améliorer le suivi et la communication en cas de retard");
  } else if (input.mainTopic === "accueil") {
    tips.push("Revoir l'accueil et le rappel des standards d'équipe");
  } else if (input.mainTopic === "prix") {
    tips.push("Valoriser la qualité ou expliquer l'offre sans promettre de remise");
  } else if (input.mainTopic === "qualité") {
    tips.push("Vérifier le produit concerné avant toute affirmation");
  } else if (input.mainTopic === "service client") {
    tips.push("Renforcer la réactivité du service client");
  } else {
    tips.push("Personnaliser la réponse avec les éléments cités dans l'avis");
  }

  return [...new Set(tips)].slice(0, 4);
}

function resolveUrgency(input: {
  sensitive: boolean;
  sentiment: AvisSentiment;
  negativeScore: number;
  mainTopic: AvisTopic;
}): AvisUrgency {
  if (input.sensitive) return "critique";
  if (input.sentiment === "negatif" && input.negativeScore >= 5) return "elevee";
  if (input.sentiment === "negatif") return "moyenne";
  if (input.sentiment === "mitige" && (input.mainTopic === "livraison" || input.mainTopic === "accueil")) {
    return "moyenne";
  }
  return "faible";
}

/** Deterministic extraction from review text — never invents facts not matched in the text. */
export function analyzeReviewText(input: {
  review: string;
  rating?: string;
  sensitive?: boolean;
  sensitiveReasons?: string[];
}): AvisAnalysis {
  const review = input.review.trim();
  const folded = foldFr(review);
  const shortReview = review.length < 40 || review.split(/\s+/).length <= 5;
  const positives = collectSignals(folded, POSITIVE_PATTERNS);
  const negatives = collectSignals(folded, NEGATIVE_PATTERNS);
  const hasContrast = CONTRAST.test(folded);
  const positiveScore = scoreSignals(positives);
  const negativeScore = scoreSignals(negatives);
  const sentiment = resolveSentiment({
    review,
    rating: input.rating ?? "",
    positiveScore,
    negativeScore,
    hasContrast,
    shortReview,
  });
  const mainTopic = detectMainTopic(folded, positives, negatives);
  const positiveLabels = uniqueLabels(positives);
  const negativeLabels = uniqueLabels(negatives);
  const sensitive = Boolean(input.sensitive);
  const sensitiveReasons = input.sensitiveReasons ?? [];

  return {
    sentiment,
    positives: positiveLabels,
    negatives: negativeLabels,
    issue: buildIssue(negatives, sentiment),
    mainTopic,
    urgency: resolveUrgency({
      sensitive,
      sentiment,
      negativeScore,
      mainTopic,
    }),
    recommendations: buildRecommendations({
      sentiment,
      mainTopic,
      positives: positiveLabels,
      negatives: negativeLabels,
      sensitive,
      shortReview,
    }),
    sensitive,
    sensitiveReasons,
    humanReviewRequired: sensitive,
  };
}

function joinFr(items: string[]) {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} et ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} et ${items[items.length - 1]}`;
}

function lowerFirst(value: string) {
  if (!value) return value;
  return value.charAt(0).toLowerCase() + value.slice(1);
}

/** Build three distinct reply variants from a grounded analysis. */
export function buildContextualResponses(input: {
  review: string;
  companyName: string;
  customerName?: string;
  analysis: AvisAnalysis;
}): AvisResponseVariant[] {
  const shop = input.companyName.trim() || "notre commerce";
  const analysis = input.analysis;
  const customer = input.customerName?.trim();
  const hello = customer ? `Bonjour ${customer}` : "Bonjour";
  const positives = analysis.positives;
  const negatives = analysis.negatives;
  const issue = analysis.issue;

  if (analysis.humanReviewRequired || analysis.sensitive) {
    const cautious = `${hello},\n\nMerci pour votre message. Votre retour nécessite une vérification attentive de notre côté. Nous vous invitons à nous contacter en privé afin d'échanger sereinement.\n\nCordialement,\n${shop}`;
    return [
      { id: "professionnelle", label: "Réponse professionnelle", text: cautious },
      {
        id: "chaleureuse",
        label: "Réponse chaleureuse",
        text: `${hello},\n\nMerci de nous avoir écrit. Nous souhaitons prendre le temps d'étudier votre situation avec soin. N'hésitez pas à nous joindre en privé : nous sommes à votre écoute.\n\nBien à vous,\n${shop}`,
      },
      {
        id: "courte",
        label: "Réponse courte et efficace",
        text: `Merci pour votre message. Nous allons vérifier attentivement votre retour et restons disponibles en privé. — ${shop}`,
      },
    ];
  }

  const posPhrase = positives.length ? joinFr(positives.map(lowerFirst)) : "";
  const negPhrase = negatives.length
    ? joinFr(negatives.map(lowerFirst))
    : issue
      ? lowerFirst(issue)
      : "";

  if (analysis.sentiment === "positif") {
    const detail = posPhrase
      ? `Nous sommes particulièrement heureux que vous ayez apprécié ${posPhrase}.`
      : "Nous sommes ravis que votre expérience vous ait satisfait(e).";
    return [
      {
        id: "professionnelle",
        label: "Réponse professionnelle",
        text: `${hello},\n\nMerci beaucoup pour votre avis. ${detail} Toute l'équipe de ${shop} reste à votre disposition pour vous accueillir à nouveau.\n\nCordialement,\nL'équipe ${shop}`,
      },
      {
        id: "chaleureuse",
        label: "Réponse chaleureuse",
        text: `${hello},\n\nQuel plaisir de lire votre message ! ${detail} Merci pour votre confiance — à très bientôt chez ${shop}.\n\nAvec le sourire,\n${shop}`,
      },
      {
        id: "courte",
        label: "Réponse courte et efficace",
        text: posPhrase
          ? `Merci pour votre avis et pour vos mots sur ${posPhrase}. Au plaisir de vous revoir chez ${shop}.`
          : `Merci pour votre avis ! Au plaisir de vous revoir chez ${shop}.`,
      },
    ];
  }

  if (analysis.sentiment === "mitige") {
    const thankPos = posPhrase
      ? `Nous sommes contents que vous ayez noté ${posPhrase}.`
      : "Merci d'avoir aussi partagé ce qui a bien fonctionné.";
    const regret = negPhrase
      ? `Nous regrettons sincèrement ${negPhrase}.`
      : "Nous prenons bien note des points à améliorer.";
    return [
      {
        id: "professionnelle",
        label: "Réponse professionnelle",
        text: `${hello},\n\nMerci pour votre retour détaillé. ${thankPos} ${regret} Si vous le souhaitez, contactez-nous en privé afin que nous puissions comprendre précisément votre expérience et progresser.\n\nCordialement,\nL'équipe ${shop}`,
      },
      {
        id: "chaleureuse",
        label: "Réponse chaleureuse",
        text: `${hello},\n\nMerci d'avoir pris le temps de nous écrire. ${thankPos} ${regret} Votre retour nous aide vraiment. N'hésitez pas à nous joindre en privé : nous sommes à votre écoute.\n\nBien à vous,\n${shop}`,
      },
      {
        id: "courte",
        label: "Réponse courte et efficace",
        text: posPhrase && negPhrase
          ? `Merci pour votre avis : nous notons ${posPhrase}, et regrettons ${negPhrase}. Écrivez-nous en privé si besoin. — ${shop}`
          : `Merci pour votre retour. Nous prenons en compte vos remarques et restons disponibles en privé. — ${shop}`,
      },
    ];
  }

  // négatif
  const apology = negPhrase
    ? `Nous sommes désolés pour ${negPhrase}.`
    : "Nous sommes désolés que votre expérience n'ait pas été à la hauteur.";
  return [
    {
      id: "professionnelle",
      label: "Réponse professionnelle",
      text: `${hello},\n\nMerci pour votre message. ${apology} Nous prenons vos remarques très au sérieux. N'hésitez pas à nous contacter en privé afin que nous puissions échanger et trouver la meilleure façon de vous aider.\n\nCordialement,\nL'équipe ${shop}`,
    },
    {
      id: "chaleureuse",
      label: "Réponse chaleureuse",
      text: `${hello},\n\nMerci d'avoir partagé votre ressenti. ${apology} Cela ne correspond pas à l'expérience que nous souhaitons offrir. Si vous le voulez bien, écrivez-nous en privé : nous voulons vraiment vous entendre.\n\nBien à vous,\n${shop}`,
    },
    {
      id: "courte",
      label: "Réponse courte et efficace",
      text: negPhrase
        ? `Merci pour votre retour. Nous regrettons ${negPhrase} et restons disponibles en privé. — ${shop}`
        : `Merci pour votre retour. Contactez-nous en privé afin que nous puissions vous aider. — ${shop}`,
    },
  ];
}

/**
 * Merge AI analysis with deterministic extraction:
 * - never invents new facts
 * - fills empty positives/negatives when text clearly contains them
 * - corrects sentiment when both poles are present
 */
export function enrichAnalysisWithHeuristics(
  review: string,
  ai: AvisAnalysis,
  rating = "",
): AvisAnalysis {
  const heuristic = analyzeReviewText({
    review,
    rating,
    sensitive: ai.sensitive,
    sensitiveReasons: ai.sensitiveReasons,
  });

  const positives = mergeUniqueLabels(ai.positives, heuristic.positives);
  const negatives = mergeUniqueLabels(
    // Drop vague AI placeholders when heuristics found concrete issues
    ai.negatives.filter((item) => !/^mécontentement/i.test(item) || heuristic.negatives.length === 0),
    heuristic.negatives,
  );

  let sentiment = ai.sentiment;
  if (positives.length > 0 && negatives.length > 0) {
    sentiment = "mitige";
  } else if (positives.length === 0 && negatives.length > 0 && sentiment === "positif") {
    sentiment = heuristic.sentiment;
  } else if (negatives.length === 0 && positives.length > 0 && sentiment === "negatif") {
    sentiment = heuristic.sentiment;
  } else if (heuristic.sentiment === "mitige" && (positives.length > 0 || negatives.length > 0)) {
    sentiment = "mitige";
  }

  const issue =
    ai.issue && !/^mécontentement exprimé/i.test(ai.issue)
      ? ai.issue
      : heuristic.issue || ai.issue;

  const mainTopic =
    ai.mainTopic && ai.mainTopic.toLowerCase() !== "expérience client"
      ? ai.mainTopic
      : heuristic.mainTopic;

  return {
    ...ai,
    sentiment,
    positives,
    negatives,
    issue,
    mainTopic,
    urgency: ai.sensitive ? "critique" : ai.urgency || heuristic.urgency,
    recommendations:
      ai.recommendations.length > 0 ? ai.recommendations : heuristic.recommendations,
    humanReviewRequired: ai.humanReviewRequired || ai.sensitive || heuristic.humanReviewRequired,
  };
}

export function responsesLookGeneric(responses: AvisResponseVariant[], analysis: AvisAnalysis) {
  if (responses.length < 3) return true;
  const blob = responses.map((item) => item.text.toLowerCase()).join("\n");
  const hints = [...analysis.positives, ...analysis.negatives, analysis.issue]
    .filter(Boolean)
    .map((item) => item.toLowerCase());
  if (hints.length === 0) return false;
  // If none of the extracted facts appear in any reply, treat as generic.
  return !hints.some((hint) => {
    const key = hint
      .replace(/^(bonne |mauvais |retard de |manque d'|manque d’)/i, "")
      .slice(0, 18)
      .toLowerCase();
    return key.length >= 5 && blob.includes(key);
  });
}
