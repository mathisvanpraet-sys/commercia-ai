/**
 * Demo / force-demo placeholders must never consume billable quotas.
 * Admin test mode always runs live OpenAI and always debits the admin test counter.
 */
export function shouldConsumeGenerationQuota(options: {
  demo: boolean;
  admin?: boolean;
}): boolean {
  if (options.admin) return true;
  return !options.demo;
}
