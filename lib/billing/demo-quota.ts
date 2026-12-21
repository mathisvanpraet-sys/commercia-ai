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

/**
 * Image / PLV credits follow the commercial plan matrix in Production.
 * Preview simulations never debit image quotas.
 */
export function shouldConsumeImageQuota(): boolean {
  return !isPreviewAiSpendLocked();
}
