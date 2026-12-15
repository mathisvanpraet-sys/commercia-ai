import { createMockVideoProvider } from "./video-mock-provider.ts";
import { createOpenAIVideoProvider } from "./video-openai-provider.ts";
import {
  getConfiguredVideoProviderId,
  isVideoProviderReady,
  type VideoProvider,
} from "./video-provider.ts";

export function resolveVideoProvider(): VideoProvider | null {
  if (!isVideoProviderReady()) return null;
  const id = getConfiguredVideoProviderId();
  if (id === "mock") return createMockVideoProvider();
  if (id === "openai") return createOpenAIVideoProvider();
  return null;
}

export function buildVideoPrompt(fields: Record<string, string>) {
  const lines = [
    `Vidéo promotionnelle pour un commerce.`,
    fields.sector ? `Secteur: ${fields.sector}.` : "",
    fields.commerceType ? `Type: ${fields.commerceType}.` : "",
    fields.objective ? `Objectif: ${fields.objective}.` : "",
    fields.tone ? `Ton: ${fields.tone}.` : "",
    fields.style ? `Style: ${fields.style}.` : "",
    fields.produit || fields.product ? `Produit/offre: ${fields.produit || fields.product}.` : "",
    fields.description || fields.prompt ? `Brief: ${fields.description || fields.prompt}.` : "",
    "Pas de texte illisible à l'écran. Ambiance réaliste commerce de proximité.",
  ];
  return lines.filter(Boolean).join(" ").slice(0, 2000);
}
