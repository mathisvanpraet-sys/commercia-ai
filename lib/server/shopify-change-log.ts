import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type ShopifyLogAction =
  | "preview"
  | "publish_blocked"
  | "publish_attempt"
  | "publish_ok"
  | "publish_error";

/** Best-effort journal — never fails the main request if table is missing. */
export async function appendShopifyChangeLog(
  admin: SupabaseClient,
  input: {
    organizationId: string;
    shopDomain: string;
    productId?: string;
    action: ShopifyLogAction;
    beforeTitle?: string;
    afterTitle?: string;
    beforeDescription?: string;
    afterDescription?: string;
    actorUserId: string;
    meta?: Record<string, unknown>;
  },
) {
  try {
    const { error } = await admin.from("shopify_change_log").insert({
      organization_id: input.organizationId,
      shop_domain: input.shopDomain.slice(0, 120),
      product_id: (input.productId ?? "").slice(0, 120),
      action: input.action,
      before_title: (input.beforeTitle ?? "").slice(0, 500),
      after_title: (input.afterTitle ?? "").slice(0, 500),
      before_description: (input.beforeDescription ?? "").slice(0, 4000),
      after_description: (input.afterDescription ?? "").slice(0, 4000),
      actor_user_id: input.actorUserId,
      meta: input.meta ?? {},
    });
    if (error) {
      // Table not applied yet — ignore.
      return { logged: false as const };
    }
    return { logged: true as const };
  } catch {
    return { logged: false as const };
  }
}
