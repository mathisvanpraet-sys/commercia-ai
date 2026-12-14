import assert from "node:assert/strict";
import test from "node:test";
import { assertToolCallable, TEXT_QUOTAS } from "../billing/plan-access.ts";
import {
  isConnectorFetchEnabled,
  isConnectorPublishEnabled,
  AVIS_FUTURE_CONNECTORS,
} from "./connectors.ts";
import { isAvisCreationContent, parseAvisContent, serializeAvisContent } from "./content.ts";
import {
  buildFallbackAvisResult,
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

test("avis positif — fallback 3 réponses + sentiment positif", () => {
  const result = buildFallbackAvisResult({
    review: baseInput.review,
    companyName: baseInput.companyName,
    rating: "5",
    sensitive: false,
    sensitiveReasons: [],
  });
  assert.equal(result.analysis.sentiment, "positif");
  assert.equal(result.responses.length, 3);
  assert.deepEqual(
    result.responses.map((item) => item.id),
    ["professionnelle", "chaleureuse", "courte"],
  );
  for (const response of result.responses) {
    assert.ok(response.text.includes("Boulangerie") || response.text.length > 20);
  }
});

test("avis négatif — fallback prudent", () => {
  const result = buildFallbackAvisResult({
    review: "Très déçu du service, attente interminable.",
    companyName: "Café Central",
    rating: "1",
    sensitive: false,
    sensitiveReasons: [],
  });
  assert.equal(result.analysis.sentiment, "negatif");
  assert.equal(result.responses.length, 3);
  assert.ok(result.analysis.issue.length > 0);
});

test("avis mitigé — note 3", () => {
  const result = buildFallbackAvisResult({
    review: "Bon produit mais service un peu lent.",
    companyName: "Boutique",
    rating: "3",
    sensitive: false,
    sensitiveReasons: [],
  });
  assert.equal(result.analysis.sentiment, "mitige");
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

test("prompt génération — n'autorise pas d'invention", () => {
  const prompt = buildAvisGeneratePrompt(baseInput, []);
  assert.ok(prompt.includes("N'invente AUCUNE information"));
  assert.ok(prompt.includes(baseInput.review));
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
