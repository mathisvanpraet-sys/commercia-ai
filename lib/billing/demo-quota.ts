import { isPreviewAiSpendLocked } from "../ai/runtime.ts";

/**
 * Demo / force-demo placeholders must never consume billable quotas.
 * Admin test mode always runs live OpenAI and always debits the admin test counter.
 * Preview simulations never debit merchant or admin quotas.
 */
export function shouldConsumeGenerationQuota(options: {
  demo: boolean;
  admin?: boolean;
}): boolean {
  if (isPreviewAiSpendLocked()) return false;
  if (options.admin) return true;
  return !options.demo;
}
