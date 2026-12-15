import { randomBytes } from "node:crypto";
import { authorizeCronRequest } from "@/lib/billing/cron-auth";
import { claimIpRateLimit, clientIpFromRequest } from "@/lib/server/ip-rate-limit";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { NextResponse } from "next/server";

/**
 * Preview-only: reset a disposable e2e Auth user password without SMTP.
 * Returns the new password once for local harness merge into TEMP creds.
 * Never use for Production users.
 */
const PREVIEW_HOST = "livffvwtlwlyrfqetbwz.supabase.co";

function previewOnly(): NextResponse | null {
  if ((process.env.VERCEL_ENV || "").trim() !== "preview") {
    return NextResponse.json({ error: "preview_only" }, { status: 404 });
  }
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return NextResponse.json({ error: "bad_supabase_url" }, { status: 503 });
  }
  if (host !== PREVIEW_HOST) {
    return NextResponse.json({ error: "refusing_non_preview_host", host }, { status: 403 });
  }
  return null;
}

/** Password sync always requires CRON_SECRET — never open Preview alone. */
function authorizePreviewOps(request: Request): boolean {
  return authorizeCronRequest(request);
}

function isAllowedE2eEmail(email: string): boolean {
  const e = email.trim().toLowerCase();
  return (
    e.includes("+commercia.e2e.") ||
    e.startsWith("commercia.cb.e2e.") ||
    e.startsWith("commercia.ops.cb.") ||
    e.startsWith("commercia.auth.full.")
  );
}

export async function POST(request: Request) {
  const blocked = previewOnly();
  if (blocked) return blocked;
  if (!authorizePreviewOps(request)) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }

  const ip = clientIpFromRequest(request);
  if (!claimIpRateLimit(`ops:preview-auth-sync-password:${ip}`, 10, 3600)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  if (!email || !isAllowedE2eEmail(email)) {
    return NextResponse.json({ error: "email_not_allowed" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "admin_unavailable" }, { status: 503 });
  }

  const { data: listed, error: listErr } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
  if (listErr) {
    return NextResponse.json({ error: listErr.message }, { status: 500 });
  }
  const user = listed?.users?.find((u) => (u.email || "").toLowerCase() === email.toLowerCase());
  if (!user) {
    return NextResponse.json({ error: "user_not_found" }, { status: 404 });
  }

  const password = `E2eSync9!${Date.now().toString(36)}${randomBytes(4).toString("hex")}`;
  const { error: updErr } = await admin.auth.admin.updateUserById(user.id, {
    password,
    email_confirm: true,
  });
  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 500 });
  }

  // Password returned once for local TEMP creds merge — do not log client-side.
  return NextResponse.json({
    ok: true,
    email,
    userIdPrefix: `${user.id.slice(0, 8)}…`,
    password,
    noEmailSent: true,
  });
}

export async function GET() {
  return NextResponse.json({ error: "Méthode non autorisée. Use POST." }, { status: 405 });
}
