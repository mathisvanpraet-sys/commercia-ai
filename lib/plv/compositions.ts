export const PLV_COMPOSITIONS = [
  {
    id: "hero-center",
    label: "Centrée impact",
    description: "Titre central, prix bien visible, badge en haut",
  },
  {
    id: "top-banner",
    label: "Bannière haute",
    description: "Badge et titre en haut, prix en bas",
  },
  {
    id: "bottom-price",
    label: "Prix bas",
    description: "Message en haut, prix promotionnel ancré en bas",
  },
  {
    id: "label-compact",
    label: "Étiquette compacte",
    description: "Composition dense pour étiquettes et stop-rayons",
  },
  {
    id: "split-promo",
    label: "Promo asymétrique",
    description: "Titre à gauche, panneau prix à droite",
  },
] as const;

export type PlvCompositionId = (typeof PLV_COMPOSITIONS)[number]["id"];

export const PLV_FONTS = [
  { id: "sora", label: "Sora", stack: "Sora, Manrope, sans-serif" },
  { id: "manrope", label: "Manrope", stack: "Manrope, sans-serif" },
  { id: "georgia", label: "Élégant serif", stack: "Georgia, 'Times New Roman', serif" },
  { id: "impact", label: "Impact commercial", stack: "Impact, Haettenschweiler, sans-serif" },
  { id: "verdana", label: "Lisible rayon", stack: "Verdana, Geneva, sans-serif" },
] as const;

export type PlvFontId = (typeof PLV_FONTS)[number]["id"];

export function resolveFontStack(id: string) {
  return PLV_FONTS.find((font) => font.id === id)?.stack ?? PLV_FONTS[0].stack;
}

export function isPlvCompositionId(value: string): value is PlvCompositionId {
  return PLV_COMPOSITIONS.some((item) => item.id === value);
}
