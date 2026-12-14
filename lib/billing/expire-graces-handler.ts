import type { SupabaseClient } from "@supabase/supabase-js";
import { authorizeCronRequest } from "./cron-auth.ts";

export type ExpireGracesResult = {
  expired: number;
  error: { code?: string } | null;
};

export type ExpireGracesDeps = {
  authorize: (request: Request) => boolean;
  createAdmin: () => SupabaseClient | null;
  expire: (admin: SupabaseClient) => Promise<ExpireGracesResult>;
  log: (
    level: "info" | "error" | "warn",
    event: string,
    fields?: Record<string, string | number | boolean | null | undefined>,
  ) => void;
};

/**
 * Official entry for grace expiry: GET + Bearer CRON_SECRET.
 * Idempotent: a second run with nothing due returns expired: 0.
 * Uses Response (not next/server) so unit tests run under plain Node.
 */
export async function handleExpireGracesGet(request: Request, deps: ExpireGracesDeps) {
  if (!deps.authorize(request)) {
    return Response.json({ error: "Non autorisé." }, { status: 401 });
  }

  const admin = deps.createAdmin();
  if (!admin) {
    return Response.json({ error: "Supabase admin indisponible." }, { status: 503 });
  }

  const { expired, error } = await deps.expire(admin);
  if (error) {
    deps.log("error", "expire_graces_failed", { code: error.code ?? null });
    return Response.json({ error: "Expiration des grâces impossible." }, { status: 500 });
  }

  deps.log("info", "expire_graces_ok", { expired });
  return Response.json({ ok: true, expired });
}

export function defaultExpireAuthorize(request: Request) {
  return authorizeCronRequest(request);
}
