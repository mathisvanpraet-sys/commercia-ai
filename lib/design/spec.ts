import { getDesignFormat, type DesignFormatId } from "./formats.ts";
import { getDesignTemplate, type DesignLayoutId } from "./templates.ts";

export type DesignDraft = {
  templateId: string;
  formatId: DesignFormatId;
  layout: DesignLayoutId;
  shopName: string;
  productName: string;
  price: string;
  slogan: string;
  promo: string;
  primaryColor: string;
  secondaryColor: string;
  textColor: string;
};

function clip(value: string, max: number) {
  return value.trim().slice(0, max);
}

function hex(value: string, fallback: string) {
  const next = value.trim();
  return /^#[0-9a-fA-F]{6}$/.test(next) ? next : fallback;
}

export function emptyDesignDraft(shopName = ""): DesignDraft {
  const template = getDesignTemplate("vitrine-classique");
  return {
    templateId: template.id,
    formatId: "instagram-square",
    layout: template.layout,
    shopName: clip(shopName, 80),
    productName: "",
    price: "",
    slogan: template.slogan,
    promo: "",
    primaryColor: template.primaryColor,
    secondaryColor: template.secondaryColor,
    textColor: template.textColor,
  };
}

export function applyDesignTemplate(draft: DesignDraft, templateId: string): DesignDraft {
  const template = getDesignTemplate(templateId);
  return {
    ...draft,
    templateId: template.id,
    layout: template.layout,
    primaryColor: template.primaryColor,
    secondaryColor: template.secondaryColor,
    textColor: template.textColor,
    slogan: draft.slogan.trim() ? draft.slogan : template.slogan,
  };
}

export function normalizeDesignDraft(input: Partial<DesignDraft> | null | undefined): DesignDraft {
  const base = emptyDesignDraft(input?.shopName ?? "");
  const format = getDesignFormat(input?.formatId ?? base.formatId);
  const template = getDesignTemplate(input?.templateId ?? base.templateId);
  return {
    templateId: template.id,
    formatId: format.id,
    layout: input?.layout ?? template.layout,
    shopName: clip(input?.shopName ?? base.shopName, 80),
    productName: clip(input?.productName ?? "", 80),
    price: clip(input?.price ?? "", 40),
    slogan: clip(input?.slogan ?? template.slogan, 120),
    promo: clip(input?.promo ?? "", 40),
    primaryColor: hex(input?.primaryColor ?? template.primaryColor, template.primaryColor),
    secondaryColor: hex(input?.secondaryColor ?? template.secondaryColor, template.secondaryColor),
    textColor: hex(input?.textColor ?? template.textColor, template.textColor),
  };
}

export function designDraftReady(draft: DesignDraft) {
  return Boolean(draft.shopName && draft.productName);
}

export function designFilename(draft: DesignDraft) {
  const format = getDesignFormat(draft.formatId);
  const raw = `${draft.shopName || "commerce"}-${draft.productName || "visuel"}-${format.id}`;
  return `${raw.replace(/[^\w\-]+/g, "_").slice(0, 70) || "visuel-commercia"}.png`;
}
