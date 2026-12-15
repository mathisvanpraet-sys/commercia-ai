/**
 * Local (non-LLM) Shopify copy helpers for preview-before-publish.
 * No OpenAI / paid calls — safe for Preview dry-runs.
 */

export type ShopifyProductDraft = {
  title: string;
  description: string;
  status?: string;
};

export type ShopifyCopyPreview = {
  before: ShopifyProductDraft;
  after: ShopifyProductDraft;
  changes: string[];
  paidAiUsed: false;
  notice: string;
};

function tidyWhitespace(text: string) {
  return text.replace(/\s+/g, " ").trim();
}

function capitalizeSentence(text: string) {
  const t = tidyWhitespace(text);
  if (!t) return t;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Heuristic SEO / marketing polish — never invents prices or discounts. */
export function buildShopifyCopyPreview(input: {
  title: string;
  description: string;
  sector?: string;
}): ShopifyCopyPreview {
  const before = {
    title: tidyWhitespace(input.title).slice(0, 200),
    description: tidyWhitespace(input.description).slice(0, 5000),
  };

  let title = before.title;
  if (title && !/[.!?]$/.test(title) && title.length < 60 && input.sector) {
    const sector = tidyWhitespace(input.sector);
    if (sector && !title.toLowerCase().includes(sector.toLowerCase())) {
      title = `${title} — ${sector}`.slice(0, 120);
    }
  }
  title = capitalizeSentence(title);

  let description = before.description;
  if (description) {
    description = capitalizeSentence(description);
    if (!/[.!?]$/.test(description)) description = `${description}.`;
    if (input.sector && !description.toLowerCase().includes(String(input.sector).toLowerCase())) {
      description = `${description} Idéal pour votre activité ${tidyWhitespace(input.sector)}.`.slice(
        0,
        5000,
      );
    }
  } else if (title) {
    description = `${title}. Description à compléter avec les bénéfices produit, matières et conseils d'utilisation.`.slice(
      0,
      5000,
    );
  }

  const after = { title, description };
  const changes: string[] = [];
  if (after.title !== before.title) changes.push("title");
  if (after.description !== before.description) changes.push("description");

  return {
    before,
    after,
    changes,
    paidAiUsed: false,
    notice:
      "Prévisualisation locale (sans IA payante). Aucune modification n'a été envoyée à Shopify.",
  };
}

export function isShopifyPublishEnabled() {
  return process.env.SHOPIFY_PUBLISH_ENABLED?.trim() === "1";
}
