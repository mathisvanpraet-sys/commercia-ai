import {
  defaultExpireAuthorize,
  handleExpireGracesGet,
} from "@/lib/billing/expire-graces-handler";
import { expireStripePaymentGraces } from "@/lib/billing/stripe-store";
import { billingLog } from "@/lib/billing/webhook-log";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";

/**
 * Production: Vercel Cron (hourly) sends Authorization: Bearer CRON_SECRET.
 * Preview: manual GET with the same Bearer header (Vercel Cron is Production-only).
 */
export async function GET(request: Request) {
  return handleExpireGracesGet(request, {
    authorize: defaultExpireAuthorize,
    createAdmin: createSupabaseAdminClient,
    expire: expireStripePaymentGraces,
    log: billingLog,
  });
}
