export const PLV_SUPPORTS = [
  "Affiche promotionnelle",
  "Affiche vitrine",
  "Étiquette de prix",
  "Stop-rayon",
  "Flyer",
  "Affiche événementielle",
  "Menu",
  "Pancarte commerciale",
] as const;

export type PlvSupport = (typeof PLV_SUPPORTS)[number];

export const PLV_STYLES = [
  "Moderne",
  "Élégant",
  "Minimaliste",
  "Premium",
  "Coloré",
  "Commercial",
  "Festif",
  "Professionnel",
  "Luxe",
  "Naturel",
  "Vintage",
] as const;

export type PlvStyle = (typeof PLV_STYLES)[number];

export type PlvFields = {
  support: PlvSupport;
  format: string;
  productName: string;
  description: string;
  priceOriginal: string;
  pricePromo: string;
  discountPercent: string;
  dateStart: string;
  dateEnd: string;
  storeName: string;
  adCopy: string;
  companyName: string;
  primaryColor: string;
  secondaryColor: string;
  style: PlvStyle;
  mood: string;
};

export type PlvTextAlign = "left" | "center" | "right";

export type PlvLayout = {
  title: string;
  subtitle: string;
  priceOriginal: string;
  pricePromo: string;
  badge: string;
  footer: string;
  storeName: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  titleSize: number;
  priceSize: number;
  showPricePanel: boolean;
  showBadge: boolean;
  panelOpacity: number;
  contentAlign: PlvTextAlign;
  logoDataUrl?: string;
};

export type PlvCreationMeta = {
  support: string;
  style: string;
  templateId?: string;
  backgroundPath?: string;
  layout: Omit<PlvLayout, "logoDataUrl">;
  fields: Partial<PlvFields>;
};
