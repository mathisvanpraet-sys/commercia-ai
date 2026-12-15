/** Known production marketing hosts — never use these as auth redirects on Preview. */
const PROD_MARKETING_HOSTS = new Set(["commercia-ai.com", "www.commercia-ai.com"]);

function stripTrailingSlash(value: string): string {
  return value.replace(/\/$/, "");
}

function isAbsoluteHttpOrigin(value: string): boolean {
  return /^https?:\/\/[^/]+$/i.test(value);
}

function hostnameOf(originOrUrl: string): string | null {
  try {
    return new URL(originOrUrl).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function isProdMarketingOrigin(originOrUrl: string): boolean {
  const host = hostnameOf(originOrUrl);
  return Boolean(host && PROD_MARKETING_HOSTS.has(host));
}

export type AppOriginEnv = {
  VERCEL_ENV?: string | null;
  VERCEL_URL?: string | null;
  NEXT_PUBLIC_SITE_URL?: string | null;
};

/**
 * Public origin for auth/billing redirects.
 *
 * Preview (`VERCEL_ENV=preview`): always prefer the request host (or VERCEL_URL).
 * Never fall back to NEXT_PUBLIC_SITE_URL when it points at Production marketing.
 * Production / local: prefer NEXT_PUBLIC_SITE_URL when it is a clean origin.
 */
export function appOrigin(request: Request, env: AppOriginEnv = process.env as AppOriginEnv): string {
  const requestOrigin = stripTrailingSlash(new URL(request.url).origin);
  const vercelEnv = (env.VERCEL_ENV ?? "").trim();
  const configuredRaw = (env.NEXT_PUBLIC_SITE_URL ?? "").trim();
  const configured = configuredRaw ? stripTrailingSlash(configuredRaw) : "";

  if (vercelEnv === "preview") {
    if (isAbsoluteHttpOrigin(requestOrigin) && !isProdMarketingOrigin(requestOrigin)) {
      return requestOrigin;
    }
    const vercelHost = (env.VERCEL_URL ?? "").trim().replace(/^https?:\/\//i, "");
    if (vercelHost) {
      const fromVercel = stripTrailingSlash(`https://${vercelHost}`);
      if (isAbsoluteHttpOrigin(fromVercel) && !isProdMarketingOrigin(fromVercel)) {
        return fromVercel;
      }
    }
    if (configured && isAbsoluteHttpOrigin(configured) && !isProdMarketingOrigin(configured)) {
      return configured;
    }
    return requestOrigin;
  }

  if (configured && isAbsoluteHttpOrigin(configured)) return configured;
  return requestOrigin;
}
