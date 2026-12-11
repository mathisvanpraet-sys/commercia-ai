export function appOrigin(request: Request) {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  if (configured && /^https?:\/\/[^/]+$/.test(configured)) return configured;
  return new URL(request.url).origin;
}
