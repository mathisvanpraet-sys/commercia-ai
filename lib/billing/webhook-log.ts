type LogFields = Record<string, string | number | boolean | null | undefined>;

const BLOCKED = /secret|key|token|password|authorization|whsec_|sk_test_|sk_live_|Bearer/i;

/** Structured billing logs — never include secrets, raw payloads, or signatures. */
export function billingLog(
  level: "info" | "warn" | "error",
  message: string,
  fields: LogFields = {},
) {
  const safe: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (BLOCKED.test(key)) continue;
    if (typeof value === "string" && BLOCKED.test(value)) {
      safe[key] = "[redacted]";
      continue;
    }
    if (value === undefined) continue;
    safe[key] = value;
  }
  const line = JSON.stringify({
    scope: "billing.webhook",
    level,
    message,
    ...safe,
    at: new Date().toISOString(),
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}
