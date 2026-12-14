import { resolveImageFormat } from "./image-formats.ts";

/** Build a French advertising visual prompt for OpenAI Images. */
export function buildImageAdPrompt(fields: Record<string, string>) {
  const format = resolveImageFormat(fields.format ?? "");
  const produit = fields.produit?.trim() ?? "";
  const description = fields.description?.trim() ?? "";
  const prix = fields.prix?.trim() ?? "";
  const style = fields.style?.trim() ?? "Photo produit réaliste";
  const texte = fields.texte?.trim() ?? "";

  const textInstruction = texte
    ? `Intègre clairement le texte publicitaire suivant dans le visuel (orthographe française exacte, lisible, hiérarchie typographique soignée) : « ${texte} ».`
    : "N'invente pas de long slogan ; tu peux afficher uniquement le nom du produit et le prix s'ils sont fournis.";

  const priceInstruction = prix
    ? `Affiche le prix « ${prix} » de façon nette et professionnelle.`
    : "N'affiche pas de prix inventé.";

  return [
    "Crée un visuel publicitaire professionnel pour un commerce de proximité français.",
    `Format / cadrage : ${format?.aspectHint ?? "square social ad"}.`,
    `Style graphique : ${style}.`,
    `Produit mis en avant : ${produit}.`,
    description ? `Contexte produit : ${description}.` : "",
    priceInstruction,
    textInstruction,
    "Composition nette, éclairage soigné, contraste élevé pour les réseaux sociaux.",
    "Pas de filigrane, pas de logo de plateforme, pas de texte illisible ou déformé.",
    "Aucun contenu choquant, politique ou trompeur.",
  ]
    .filter(Boolean)
    .join("\n");
}
