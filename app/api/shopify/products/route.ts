import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptSecret } from "@/lib/integrations/shopify-crypto";
import { withBusinessOrg } from "@/lib/server/org-route";
import { gateShopifyToolCall } from "@/lib/server/shopify-tool-gate";
import { NextResponse } from "next/server";

type ProductRow = {
  id: string;
  title: string;
  description: string;
  status: string;
  price: string | null;
  imageUrl: string | null;
};

async function loadActiveToken(
  admin: SupabaseClient,
  organizationId: string,
  connectionId?: string | null,
) {
  let query = admin
    .from("shopify_connections")
    .select("id, shop_domain, access_token_ciphertext")
    .eq("organization_id", organizationId)
    .is("revoked_at", null);
  if (connectionId) query = query.eq("id", connectionId);
  const { data } = await query
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
}

/** List products for the connected shop. Tokens stay server-side. */
export async function GET(request: Request) {
  const ctx = await withBusinessOrg("content.view");
  if ("error" in ctx) return ctx.error;
  const toolGate = gateShopifyToolCall({
    plan: ctx.account.plan,
    isAdmin: ctx.account.isAdmin,
  });
  if (toolGate) return toolGate;

  const connectionId = new URL(request.url).searchParams.get("connectionId")?.trim() || null;
  const conn = await loadActiveToken(
    ctx.admin,
    ctx.membership.organizationId,
    connectionId,
  );
  if (!conn) {
    return NextResponse.json({ error: "Aucune boutique Shopify connectée." }, { status: 404 });
  }

  let token: string;
  try {
    token = decryptSecret(conn.access_token_ciphertext);
  } catch {
    return NextResponse.json({ error: "Jeton boutique illisible." }, { status: 500 });
  }

  const query = `
    {
      products(first: 25, query: "status:active") {
        edges {
          node {
            id
            title
            status
            descriptionHtml
            featuredImage { url }
            priceRangeV2 { minVariantPrice { amount currencyCode } }
          }
        }
      }
    }
  `;

  try {
    const response = await fetch(
      `https://${conn.shop_domain}/admin/api/2024-10/graphql.json`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Shopify-Access-Token": token,
        },
        body: JSON.stringify({ query }),
      },
    );
    const data = (await response.json().catch(() => ({}))) as {
      data?: {
        products?: {
          edges?: Array<{
            node: {
              id: string;
              title: string;
              status: string;
              descriptionHtml?: string;
              featuredImage?: { url?: string } | null;
              priceRangeV2?: { minVariantPrice?: { amount?: string; currencyCode?: string } };
            };
          }>;
        };
      };
      errors?: unknown;
    };

    if (!response.ok || data.errors) {
      return NextResponse.json(
        { error: "Lecture produits Shopify refusée. Vérifiez les scopes read_products." },
        { status: 502 },
      );
    }

    const products: ProductRow[] = (data.data?.products?.edges ?? []).map((edge) => {
      const node = edge.node;
      const amount = node.priceRangeV2?.minVariantPrice?.amount;
      const currency = node.priceRangeV2?.minVariantPrice?.currencyCode;
      return {
        id: node.id,
        title: node.title,
        description: (node.descriptionHtml ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
        status: node.status,
        price: amount ? `${amount} ${currency ?? ""}`.trim() : null,
        imageUrl: node.featuredImage?.url ?? null,
      };
    });

    return NextResponse.json({
      connectionId: conn.id,
      shopDomain: conn.shop_domain,
      products,
      notice: "Aucune modification boutique n'a été effectuée.",
    });
  } catch {
    return NextResponse.json({ error: "Réseau Shopify indisponible." }, { status: 502 });
  }
}
