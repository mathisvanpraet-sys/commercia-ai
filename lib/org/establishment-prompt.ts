/** Pure helpers for injecting verified establishment context into AI fields/prompts. */

export type EstablishmentPromptSource = {
  name: string;
  address: string;
  postalCode: string;
  city: string;
  sector: string;
  description: string;
  commercialInfo: string;
  brandPrimary: string;
  brandSecondary: string;
};

const TOOLS_WITH_ESTABLISHMENT_CONTEXT = new Set([
  "instagram",
  "facebook",
  "publications",
  "descriptions",
  "promotions",
  "tiktok",
  "assistant",
  "avis",
  "calendrier",
  "visuels",
  "images",
  "plv",
]);

export function toolUsesEstablishmentContext(tool: string) {
  return TOOLS_WITH_ESTABLISHMENT_CONTEXT.has(tool);
}

/** Merge verified establishment into tool fields. User-edited fields win when non-empty. */
export function mergeEstablishmentIntoFields(
  fields: Record<string, string>,
  establishment: EstablishmentPromptSource | null,
  tool: string,
): Record<string, string> {
  if (!establishment || !toolUsesEstablishmentContext(tool)) return fields;
  const next = { ...fields };

  if (!next.commerce?.trim()) next.commerce = establishment.name;
  if (!next.activite?.trim() && establishment.sector) next.activite = establishment.sector;
  if (!next.couleurs?.trim()) {
    next.couleurs = `${establishment.brandPrimary}, ${establishment.brandSecondary}`;
  }
  if (!next.storeName?.trim()) next.storeName = establishment.name;
  if (!next.companyName?.trim()) next.companyName = establishment.name;
  if (!next.primaryColor?.trim()) next.primaryColor = establishment.brandPrimary;
  if (!next.secondaryColor?.trim()) next.secondaryColor = establishment.brandSecondary;

  const lines = [
    `Nom commercial : ${establishment.name}`,
    establishment.sector ? `Secteur : ${establishment.sector}` : "",
    [establishment.address, establishment.postalCode, establishment.city].filter(Boolean).length
      ? `Adresse : ${[establishment.address, establishment.postalCode, establishment.city].filter(Boolean).join(", ")}`
      : "",
    establishment.description ? `Description : ${establishment.description.slice(0, 400)}` : "",
    establishment.commercialInfo
      ? `Informations commerciales : ${establishment.commercialInfo.slice(0, 600)}`
      : "",
    `Identité visuelle : primaire ${establishment.brandPrimary}, secondaire ${establishment.brandSecondary}`,
  ].filter(Boolean);

  next.__establishment_context = lines.join("\n");
  return next;
}
