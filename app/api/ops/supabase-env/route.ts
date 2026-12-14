import { authorizeCronRequest, probeCronAuth } from "@/lib/billing/cron-auth";
import { KNOWN_PREVIEW_SUPABASE_HOST } from "@/lib/ops/preview-safety";
import { auditSupabaseEnv } from "@/lib/ops/supabase-env-audit";
import { NextResponse } from "next/server";

/**
 * Read-only Supabase host audit. GET only — no writes.
 * Auth: Authorization Bearer CRON_SECRET (same as expire-graces).
 * 401 responses include authProbe flags only (no secrets).
 */
export async function GET(request: Request) {
  const authProbe = probeCronAuth(request);

  if (!authorizeCronRequest(request)) {
    return NextResponse.json(
      {
        error: "Non autorisé.",
        authProbe,
      },
      { status: 401 },
    );
  }

  const audit = auditSupabaseEnv();
  const previewValidated =
    audit.adminClientAllowed &&
    audit.adminWouldUsePreview &&
    audit.adminResolvedHost === KNOWN_PREVIEW_SUPABASE_HOST &&
    (audit.hostsMatch === true || audit.hostsMatch === null);

  return NextResponse.json({
    ok: previewValidated || (audit.adminClientAllowed && audit.deployEnv === "production"),
    previewValidated,
    admin: {
      allowed: audit.adminClientAllowed,
      host: audit.adminResolvedHost,
      source: audit.adminSource,
      blockedReason: audit.adminBlockedReason,
      usesPreviewProject: audit.adminWouldUsePreview,
      usesProductionProject: audit.adminWouldUseProd,
    },
    audit,
    expectedPreviewHost: KNOWN_PREVIEW_SUPABASE_HOST,
    authProbe: {
      secretConfigured: true,
      secretLengthValid: true,
      bearerProvided: true,
      authorizationFormatValid: true,
    },
  });
}

export async function POST() {
  return NextResponse.json({ error: "Méthode non autorisée." }, { status: 405 });
}

export async function PUT() {
  return NextResponse.json({ error: "Méthode non autorisée." }, { status: 405 });
}

export async function PATCH() {
  return NextResponse.json({ error: "Méthode non autorisée." }, { status: 405 });
}

export async function DELETE() {
  return NextResponse.json({ error: "Méthode non autorisée." }, { status: 405 });
}
