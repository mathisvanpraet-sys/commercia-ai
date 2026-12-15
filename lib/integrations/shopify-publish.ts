import { isShopifyPublishEnabled } from "./shopify-copy.ts";

/** Exact phrase required in addition to confirm:true before any live write attempt. */
export const SHOPIFY_PUBLISH_CONFIRM_PHRASE = "PUBLIER SUR SHOPIFY";

/**
 * Second opt-in for real Admin GraphQL mutation.
 * Requires SHOPIFY_PUBLISH_ENABLED=1 AND SHOPIFY_LIVE_WRITE=1.
 * Default off — never claim publish without this.
 */
export function isShopifyLiveWriteEnabled() {
  return (
    isShopifyPublishEnabled() && process.env.SHOPIFY_LIVE_WRITE?.trim() === "1"
  );
}

export function assertShopifyPublishHumanConfirm(input: {
  confirm: unknown;
  confirmPhrase: unknown;
}): { ok: true } | { ok: false; error: string; status: number } {
  if (input.confirm !== true) {
    return {
      ok: false,
      error: "Validation humaine requise (confirm: true). Aucune écriture effectuée.",
      status: 400,
    };
  }
  const phrase =
    typeof input.confirmPhrase === "string" ? input.confirmPhrase.trim() : "";
  if (phrase !== SHOPIFY_PUBLISH_CONFIRM_PHRASE) {
    return {
      ok: false,
      error: `Saisissez exactement « ${SHOPIFY_PUBLISH_CONFIRM_PHRASE} » pour confirmer. Aucune écriture effectuée.`,
      status: 400,
    };
  }
  return { ok: true };
}

export type ShopifyProductUpdateInput = {
  shopDomain: string;
  accessToken: string;
  productGid: string;
  title: string;
  descriptionHtml: string;
};

/**
 * Prepared Admin GraphQL productUpdate.
 * Call only when isShopifyLiveWriteEnabled() is true and human confirm passed.
 * Never invent success — caller must check GraphQL errors.
 */
export async function executeShopifyProductUpdate(
  input: ShopifyProductUpdateInput,
): Promise<
  | { ok: true; productId: string }
  | { ok: false; error: string; httpStatus?: number }
> {
  const mutation = `
    mutation productUpdate($input: ProductInput!) {
      productUpdate(input: $input) {
        product { id title }
        userErrors { field message }
      }
    }
  `;
  try {
    const response = await fetch(
      `https://${input.shopDomain}/admin/api/2024-10/graphql.json`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Shopify-Access-Token": input.accessToken,
        },
        body: JSON.stringify({
          query: mutation,
          variables: {
            input: {
              id: input.productGid,
              title: input.title.slice(0, 255),
              descriptionHtml: input.descriptionHtml.slice(0, 20000),
            },
          },
        }),
      },
    );
    const data = (await response.json().catch(() => ({}))) as {
      data?: {
        productUpdate?: {
          product?: { id?: string } | null;
          userErrors?: Array<{ message?: string }>;
        };
      };
      errors?: Array<{ message?: string }>;
    };
    if (!response.ok) {
      return { ok: false, error: `Shopify HTTP ${response.status}`, httpStatus: response.status };
    }
    const userErrors = data.data?.productUpdate?.userErrors ?? [];
    if (userErrors.length || data.errors?.length) {
      const msg =
        userErrors[0]?.message ||
        data.errors?.[0]?.message ||
        "Erreur GraphQL Shopify";
      return { ok: false, error: msg.slice(0, 300) };
    }
    const id = data.data?.productUpdate?.product?.id;
    if (!id) {
      return { ok: false, error: "Réponse Shopify sans product.id — aucune confirmation d'écriture." };
    }
    return { ok: true, productId: id };
  } catch {
    return { ok: false, error: "Réseau Shopify indisponible." };
  }
}
