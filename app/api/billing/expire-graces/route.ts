import {
  defaultExpireAuthorize,
  handleExpireGracesGet,
} from "@/lib/billing/expire-graces-handler";
import { logCronAuthDiagnostics } from "@/lib/billing/cron-auth";
import { expireStripePaymentGraces } from "@/lib/billing/stripe-store";
import { billingLog } from "@/lib/billing/webhook-log";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";

/**
 * Manual Preview trigger (and future Production cron): GET only.
 * Authorization: Bearer CRON_SECRET (required).
 * No vercel.json crons — nothing runs automatically on Production for now.
 */
export async function GET(request: Request) {
  // TEMPORARY: Preview 401 diagnostics — remove after root cause is confirmed.
  logCronAuthDiagnostics(request);

  return handleExpireGracesGet(request, {
    authorize: defaultExpireAuthorize,
    createAdmin: createSupabaseAdminClient,
    expire: expireStripePaymentGraces,
    log: billingLog,
  });
}
