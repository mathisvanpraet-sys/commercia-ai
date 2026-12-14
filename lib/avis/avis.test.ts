import assert from "node:assert/strict";
import test from "node:test";
import { assertToolCallable, TEXT_QUOTAS } from "../billing/plan-access.ts";
import {
  analyzeReviewText,
  buildContextualResponses,
  enrichAnalysisWithHeuristics,
} from "./analyze.ts";
import {
  isConnectorFetchEnabled,
  isConnectorPublishEnabled,
  AVIS_FUTURE_CONNECTORS,
} from "./connectors.ts";
import { isAvisCreationContent, parseAvisContent, serializeAvisContent } from "./content.ts";
import {
  buildFallbackAvisResult,
  finalizeAvisGeneration,
  parseAssistImproved,
  parseAvisGenerateResponse,
} from "./parse.ts";
import { buildAvisAssistPrompt, buildAvisGeneratePrompt } from "./prompt.ts";
import { detectSensitiveSituations } from "./sensitive.ts";
import type { AvisCreationPayload, AvisInput } from "./types.ts";
import { parseAvisInput } from "./validate.ts";

const baseInput: AvisInput = {
  review: "Accueil excellent et pains délicieux, je reviendrai volontiers.",
  companyName: "Boulangerie du Parc",
  sector: "Boulangerie",
  customerName: "Marie",
  rating: "5",
  platform: "Google",
  context: "",
  tone: "Chaleureux",
};

const REVIEW_A = "Très mauvais accueil, personnel désagréable.";
const REVIEW_B = "Excellent magasin, produits de qualité et personnel très sympathique.";
const REVIEW_C =
  "Très déçu de mon expérience. La livraison a pris beaucoup de retard et personne ne m'a prévenu. Le produit est cependant de bonne qualité.";
const REVIEW_D = "Pas terrible.";
const REVIEW_E = "Très bon produit, dommage que le prix soit un peu élevé.";

function assertNoInvention(text: string, forbidden: string[]) {
  const lower = text.toLowerCase();
  for (const word of forbidden) {
    assert.equal(lower.includes(word.toLowerCase()), false, `invention détectée: ${word}`);
  }
}

test("accès Free refusé pour avis", () => {
  const result = assertToolCallable("free", "avis");
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.reason, "plan");
});

test("accès Premium / Pro / Business autorisé pour avis (quota texte)", () => {
  assert.equal(assertToolCallable("premium", "avis").ok, true);
  assert.equal(assertToolCallable("pro", "avis").ok, true);
  assert.equal(assertToolCallable("business", "avis").ok, true);
  assert.ok(TEXT_QUOTAS.premium > 0);
});

test("validation — avis vide refusé", () => {
  assert.equal(parseAvisInput({ review: "" }), null);
  assert.equal(parseAvisInput({ review: "court" }), null);
});

test("validation — texte trop long tronqué, avis valide accepté", () => {
  const long = "x".repeat(5000);
  const parsed = parseAvisInput({
    review: long,
    companyName: "Test",
    platform: "Google",
    tone: "Professionnel",
  });
  assert.ok(parsed);
  assert.equal(parsed!.review.length, 3500);
});

test("A — avis négatif : mauvais accueil", () => {
  const result = buildFallbackAvisResult({
    review: REVIEW_A,
    companyName: "Boutique Nord",
    rating: "",
    sensitive: false,
    sensitiveReasons: [],
  });
  assert.equal(result.analysis.sentiment, "negatif");
  assert.equal(result.analysis.positives.length, 0);
  assert.ok(result.analysis.negatives.some((item) => /accueil/i.test(item)));
  assert.ok(result.analysis.mainTopic === "accueil" || /accueil/i.test(result.analysis.issue));
  assert.equal(result.responses.length, 3);
  const blob = result.responses.map((item) => item.text).join("\n").toLowerCase();
  assert.ok(blob.includes("accueil") || blob.includes("désol"));
  assertNoInvention(blob, ["remboursement", "avoir offert", "nous avons remboursé"]);
});

test("B — avis positif : magasin et personnel", () => {
  const result = buildFallbackAvisResult({
    review: REVIEW_B,
    companyName: "Maison Albane",
    rating: "5",
    sensitive: false,
    sensitiveReasons: [],
  });
  assert.equal(result.analysis.sentiment, "positif");
  assert.ok(result.analysis.positives.length >= 1);
  assert.equal(result.analysis.negatives.length, 0);
  assert.ok(
    result.analysis.positives.some(
      (item) => /qualité|magasin|personnel|sympathique|accueil/i.test(item),
    ),
  );
  const blob = result.responses.map((item) => item.text).join("\n").toLowerCase();
  assert.ok(blob.includes("merci"));
  assert.ok(result.responses[0].text !== result.responses[1].text);
  assert.ok(result.responses[1].text !== result.responses[2].text);
});

test("C — avis mitigé livraison : qualité + retard + communication", () => {
  const result = buildFallbackAvisResult({
    review: REVIEW_C,
    companyName: "Commerce Test",
    rating: "",
    sensitive: false,
    sensitiveReasons: [],
  });
  assert.equal(result.analysis.sentiment, "mitige");
  assert.ok(
    result.analysis.positives.some((item) => /qualité/i.test(item)),
    `positifs attendus, reçu: ${JSON.stringify(result.analysis.positives)}`,
  );
  assert.ok(
    result.analysis.negatives.some((item) => /retard|livraison/i.test(item)),
    `négatifs retard attendus: ${JSON.stringify(result.analysis.negatives)}`,
  );
  assert.ok(
    result.analysis.negatives.some((item) => /prévenu|information|communication|suivi/i.test(item)),
    `négatifs communication attendus: ${JSON.stringify(result.analysis.negatives)}`,
  );
  assert.equal(result.analysis.mainTopic, "livraison");
  assert.ok(/retard|livraison|information|prévenu/i.test(result.analysis.issue));
  assert.ok(result.analysis.recommendations.some((item) => /suivi|communication|retard/i.test(item)));

  const blob = result.responses.map((item) => item.text).join("\n").toLowerCase();
  assert.ok(blob.includes("qualité"));
  assert.ok(blob.includes("retard") || blob.includes("livraison"));
  assert.ok(blob.includes("prévenu") || blob.includes("information") || blob.includes("communication") || blob.includes("suivi") || blob.includes("manque"));
  assertNoInvention(blob, ["remboursement", "bon d'achat", "nous avons déjà compensé"]);
  assert.ok(result.responses[0].text.length > result.responses[2].text.length);
});

test("D — avis court : pas d'analyse artificielle", () => {
  const result = buildFallbackAvisResult({
    review: REVIEW_D,
    companyName: "Café",
    rating: "",
    sensitive: false,
    sensitiveReasons: [],
  });
  assert.equal(result.analysis.sentiment, "negatif");
  assert.ok(result.analysis.positives.length <= 1);
  assert.ok(result.analysis.recommendations.length <= 4);
  assert.ok(result.responses[2].text.length < 220);
});

test("E — positif avec petite critique prix → mitigé", () => {
  const result = buildFallbackAvisResult({
    review: REVIEW_E,
    companyName: "Boutique",
    rating: "",
    sensitive: false,
    sensitiveReasons: [],
  });
  assert.equal(result.analysis.sentiment, "mitige");
  assert.ok(result.analysis.positives.length >= 1);
  assert.ok(result.analysis.negatives.some((item) => /prix/i.test(item)));
  const blob = result.responses.map((item) => item.text).join("\n").toLowerCase();
  assert.ok(blob.includes("prix") || blob.includes("produit"));
  assertNoInvention(blob, ["remise de", "nous offrons -10", "remboursement"]);
});

test("enrichissement IA — complète les positifs manquants sans inventer", () => {
  const weakAi = {
    sentiment: "negatif" as const,
    positives: [] as string[],
    negatives: ["Mécontentement"],
    issue: "Mécontentement exprimé dans l'avis",
    mainTopic: "Expérience client",
    urgency: "moyenne" as const,
    recommendations: ["Répondre"],
    sensitive: false,
    sensitiveReasons: [] as string[],
    humanReviewRequired: false,
  };
  const enriched = enrichAnalysisWithHeuristics(REVIEW_C, weakAi);
  assert.equal(enriched.sentiment, "mitige");
  assert.ok(enriched.positives.some((item) => /qualité/i.test(item)));
  assert.ok(enriched.negatives.some((item) => /retard|livraison/i.test(item)));
});

test("finalize — remplace réponses génériques par versions contextualisées", () => {
  const analysis = analyzeReviewText({ review: REVIEW_C });
  const generic = [
    {
      id: "professionnelle" as const,
      label: "Réponse professionnelle",
      text: "Bonjour,\n\nMerci pour votre retour. Nous prenons note.\n\nCordialement",
    },
    {
      id: "chaleureuse" as const,
      label: "Réponse chaleureuse",
      text: "Bonjour,\n\nMerci !\n\nBien à vous",
    },
    {
      id: "courte" as const,
      label: "Réponse courte et efficace",
      text: "Merci pour votre retour.",
    },
  ];
  const finalized = finalizeAvisGeneration({
    review: REVIEW_C,
    companyName: "Shop",
    rating: "",
    analysis,
    responses: generic,
  });
  const blob = finalized.responses.map((item) => item.text).join("\n").toLowerCase();
  assert.ok(blob.includes("qualité"));
});

test("situation sensible — détection + humanReview", () => {
  const detected = detectSensitiveSituations(
    "Je vais porter plainte auprès de mon avocat pour cette intoxication.",
  );
  assert.equal(detected.sensitive, true);
  assert.ok(detected.reasons.length >= 2);
  const result = buildFallbackAvisResult({
    review: "intoxication et plainte",
    companyName: "Restaurant",
    rating: "1",
    sensitive: true,
    sensitiveReasons: detected.reasons,
  });
  assert.equal(result.analysis.humanReviewRequired, true);
  assert.equal(result.analysis.urgency, "critique");
  assert.ok(result.responses[0].text.toLowerCase().includes("vérification"));
});

test("parse génération IA — trois réponses", () => {
  const raw = JSON.stringify({
    analysis: {
      sentiment: "positif",
      positives: ["accueil"],
      negatives: [],
      issue: "",
      mainTopic: "accueil",
      urgency: "faible",
      recommendations: ["remercier"],
      sensitive: false,
      sensitiveReasons: [],
      humanReviewRequired: false,
    },
    responses: [
      { id: "professionnelle", label: "Pro", text: "Merci pour votre avis professionnel." },
      { id: "chaleureuse", label: "Warm", text: "Merci beaucoup, au plaisir !" },
      { id: "courte", label: "Short", text: "Merci et à bientôt." },
    ],
  });
  const parsed = parseAvisGenerateResponse(raw);
  assert.ok(parsed);
  assert.equal(parsed!.responses.length, 3);
  assert.equal(parsed!.analysis.sentiment, "positif");
});

test("correction / assist — parse JSON improved", () => {
  const parsed = parseAssistImproved(
    '{"improved":"Merci pour votre retour précieux.","notes":"Orthographe corrigée"}',
  );
  assert.ok(parsed);
  assert.equal(parsed!.improved, "Merci pour votre retour précieux.");
});

test("traduction — prompt contient langue cible", () => {
  const prompt = buildAvisAssistPrompt({
    action: "translate",
    draft: "Merci pour votre avis.",
    review: baseInput.review,
    sector: "Boulangerie",
    language: "anglais",
  });
  assert.ok(prompt.includes("anglais"));
  assert.ok(prompt.includes("translate"));
});

test("prompt génération — règles mitigé + anti-invention", () => {
  const prompt = buildAvisGeneratePrompt(baseInput, []);
  assert.ok(prompt.includes("N'invente AUCUNE information"));
  assert.ok(prompt.includes("mitigé") || prompt.includes("mitige"));
  assert.ok(prompt.includes(baseInput.review));
});

test("réponses contextuelles distinctes pour mitigé", () => {
  const analysis = analyzeReviewText({ review: REVIEW_C });
  const responses = buildContextualResponses({
    review: REVIEW_C,
    companyName: "Atelier",
    analysis,
  });
  assert.equal(new Set(responses.map((item) => item.text)).size, 3);
});

test("sauvegarde / historique — serialize + parse content", () => {
  const fallback = buildFallbackAvisResult({
    review: baseInput.review,
    companyName: baseInput.companyName,
    rating: "5",
    sensitive: false,
    sensitiveReasons: [],
  });
  const payload: AvisCreationPayload = {
    kind: "avis-assistant",
    version: 1,
    input: baseInput,
    analysis: fallback.analysis,
    responses: fallback.responses,
    selectedResponseId: "chaleureuse",
    editedResponse: fallback.responses[1].text,
  };
  const serialized = serializeAvisContent(payload);
  assert.equal(isAvisCreationContent(serialized), true);
  const parsed = parseAvisContent(serialized);
  assert.ok(parsed);
  assert.equal(parsed!.selectedResponseId, "chaleureuse");
  assert.equal(parsed!.responses.length, 3);
});

test("favoris / suppression — contenu non avis rejeté", () => {
  assert.equal(parseAvisContent("simple texte"), null);
  assert.equal(isAvisCreationContent("{}"), false);
});

test("connexions futures — fetch et publish désactivés", () => {
  assert.ok(AVIS_FUTURE_CONNECTORS.length >= 4);
  for (const connector of AVIS_FUTURE_CONNECTORS) {
    assert.equal(isConnectorFetchEnabled(connector.id), false);
    assert.equal(isConnectorPublishEnabled(connector.id), false);
  }
});

test("débit quota — outil avis = texte (pas image)", () => {
  const access = assertToolCallable("premium", "avis");
  assert.equal(access.ok, true);
  if (access.ok) assert.equal(access.access.kind, "text");
});
