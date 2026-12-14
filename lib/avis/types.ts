export const AVIS_PLATFORMS = [
  "Google",
  "Facebook",
  "Tripadvisor",
  "Trustpilot",
  "Autre",
] as const;

export type AvisPlatform = (typeof AVIS_PLATFORMS)[number];

export const AVIS_TONES = [
  "Professionnel",
  "Chaleureux",
  "Concis",
  "Commercial",
  "Élégant",
  "Empathique",
  "Direct",
  "Humoristique",
] as const;

export type AvisTone = (typeof AVIS_TONES)[number];

export const AVIS_SECTORS = [
  "Restaurant",
  "Boulangerie",
  "Commerce alimentaire",
  "Boutique",
  "Beauté",
  "Hôtellerie",
  "Services",
  "Autre",
] as const;

export const AVIS_ASSIST_ACTIONS = [
  "improve",
  "correct",
  "shorten",
  "warmer",
  "more_professional",
  "dedupe",
  "adapt_sector",
  "regenerate",
  "translate",
] as const;

export type AvisAssistAction = (typeof AVIS_ASSIST_ACTIONS)[number];

export type AvisSentiment = "positif" | "mitige" | "negatif";

export type AvisUrgency = "faible" | "moyenne" | "elevee" | "critique";

export type AvisInput = {
  review: string;
  companyName: string;
  sector: string;
  customerName: string;
  rating: string;
  platform: AvisPlatform | string;
  context: string;
  tone: AvisTone | string;
};

export type AvisAnalysis = {
  sentiment: AvisSentiment;
  positives: string[];
  negatives: string[];
  issue: string;
  mainTopic: string;
  urgency: AvisUrgency;
  recommendations: string[];
  sensitive: boolean;
  sensitiveReasons: string[];
  humanReviewRequired: boolean;
};

export type AvisResponseVariant = {
  id: "professionnelle" | "chaleureuse" | "courte";
  label: string;
  text: string;
};

export type AvisCreationPayload = {
  kind: "avis-assistant";
  version: 1;
  input: AvisInput;
  analysis: AvisAnalysis;
  responses: AvisResponseVariant[];
  selectedResponseId?: string;
  editedResponse?: string;
};
