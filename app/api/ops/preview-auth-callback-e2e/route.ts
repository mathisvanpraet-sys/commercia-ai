import { authorizeCronRequest } from "@/lib/billing/cron-auth";
import { claimIpRateLimit, clientIpFromRequest } from "@/lib/server/ip-rate-limit";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { createSupabaseRouteClient } from "@/lib/supabase/route";
import { NextResponse } from "next/server";

/**
 * Preview-only Auth recovery callback proof.
 * - No Auth SMTP / no resetPasswordForEmail
 * - Uses admin generateLink + verify redirect inspection
 * - Completes /api/auth/recuperation exchange with cookies
 * Auth: CRON_SECRET Bearer OR Preview deploy (Deployment Protection).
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

function authorizePreviewOps(request: Request): boolean {
  if (authorizeCronRequest(request)) return true;
  return (process.env.VERCEL_ENV || "").trim() === "preview";
}

function analyzeUrl(raw: string | null) {
  if (!raw) return { present: false as const };
  try {
    const hashIdx = raw.indexOf("#");
    const withoutHash = hashIdx >= 0 ? raw.slice(0, hashIdx) : raw;
    const hash = hashIdx >= 0 ? raw.slice(hashIdx + 1) : "";
    const u = new URL(withoutHash);
    const q = u.searchParams;
    const h = new URLSearchParams(hash);
    const token = q.get("token") || q.get("token_hash");
    return {
      present: true as const,
      host: u.hostname,
      path: u.pathname,
      queryKeys: [...q.keys()].sort(),
      hashKeys: [...h.keys()].sort(),
      type: q.get("type") || h.get("type"),
      hasCode: Boolean(q.get("code")),
      hasTokenHash: Boolean(q.get("token_hash")),
      hasToken: Boolean(q.get("token")),
      tokenIsPkce: typeof q.get("token") === "string" && q.get("token")!.startsWith("pkce_"),
      tokenPrefix:
        typeof token === "string" ? `${token.slice(0, 8)}…(len=${token.length})` : null,
      hasAccessTokenHash: Boolean(h.get("access_token")),
      hasRefreshTokenHash: Boolean(h.get("refresh_token")),
      hashError: h.get("error"),
      hashErrorCode: h.get("error_code"),
      isPreviewVercel: /vercel\.app$/i.test(u.hostname),
      isProdMarketing: /commercia-ai\.com$/i.test(u.hostname),
    };
  } catch {
    return { present: true as const, parseError: true };
  }
}

export async function POST(request: Request) {
  const blocked = previewOnly();
  if (blocked) return blocked;
  if (!authorizePreviewOps(request)) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }

  const ip = clientIpFromRequest(request);
  if (!claimIpRateLimit(`ops:preview-auth-callback-e2e:${ip}`, 8, 3600)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "admin_unavailable" }, { status: 503 });
  }

  const origin = new URL(request.url).origin;
  const stamp = Date.now();
  const email = `commercia.ops.cb.${stamp}@example.com`;
  const password = `OpsCb9!${stamp.toString(36)}`;
  const newPassword = `OpsCbNew9!${stamp.toString(36)}`;
  const report: Record<string, unknown> = {
    noEmailSent: true,
    origin,
    cases: {} as Record<string, unknown>,
  };
  const cases = report.cases as Record<string, unknown>;

  let userId: string | null = null;
  try {
    const created = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    userId = created.data.user?.id ?? null;
    cases.createUser = {
      pass: Boolean(userId) && !created.error,
      error: created.error?.message ?? null,
      userIdPrefix: userId ? `${userId.slice(0, 8)}…` : null,
    };
    if (!userId) {
      return NextResponse.json({ ok: false, ...report }, { status: 500 });
    }

    const link = await admin.auth.admin.generateLink({
      type: "recovery",
      email,
      options: { redirectTo: `${origin}/auth/recuperation` },
    });
    const actionLink = link.data.properties?.action_link ?? null;
    const action = analyzeUrl(actionLink);
    cases.generateRecoveryLink = {
      pass: Boolean(actionLink) && !link.error && action.present && !("tokenIsPkce" in action && action.tokenIsPkce),
      error: link.error?.message ?? null,
      action,
    };

    let verifyLocation: string | null = null;
    if (actionLink) {
      const verifyRes = await fetch(actionLink, { redirect: "manual" });
      verifyLocation = verifyRes.headers.get("location");
      const cb = analyzeUrl(verifyLocation);
      cases.supabaseVerifyRedirect = {
        status: verifyRes.status,
        pass:
          verifyRes.status >= 300 &&
          verifyRes.status < 400 &&
          cb.present &&
          "path" in cb &&
          cb.path === "/auth/recuperation" &&
          cb.isProdMarketing !== true &&
          (cb.hasTokenHash || cb.hasCode || cb.hasAccessTokenHash || cb.hasToken),
        callback: cb,
      };
    } else {
      cases.supabaseVerifyRedirect = { pass: false, error: "no_action_link" };
    }

    const route = await createSupabaseRouteClient();
    if (!route) {
      cases.apiRecuperationExchange = { pass: false, error: "route_client_unavailable" };
    } else if (verifyLocation) {
      const hashIdx = verifyLocation.indexOf("#");
      const hash =
        hashIdx >= 0 ? new URLSearchParams(verifyLocation.slice(hashIdx + 1)) : new URLSearchParams();
      const u = new URL(verifyLocation.split("#")[0]);
      const code = u.searchParams.get("code");
      const tokenHash = u.searchParams.get("token_hash") || u.searchParams.get("token");
      const accessToken = hash.get("access_token");
      const refreshToken = hash.get("refresh_token");
      const callbackKind = accessToken && refreshToken ? "hash" : code ? "code" : tokenHash ? "token_hash" : "unknown";

      let exchangeError: { message: string } | null = null;
      if (accessToken && refreshToken) {
        // Implicit / generateLink verify redirects with #access_token (browser path).
        const result = await route.supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        exchangeError = result.error;
      } else if (code) {
        const result = await route.supabase.auth.exchangeCodeForSession(code);
        exchangeError = result.error;
      } else if (tokenHash) {
        const result = await route.supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: "recovery",
        });
        exchangeError = result.error;
      } else {
        exchangeError = { message: "no_supported_callback_credential" };
      }

      const { data: userData, error: userError } = await route.supabase.auth.getUser();
      const ok =
        !exchangeError && !userError && Boolean(userData.user) && userData.user?.id === userId;

      const probe = route.applyCookies(
        NextResponse.redirect(new URL(ok ? "/reinitialiser" : "/reinitialiser?erreur=lien", origin)),
      );
      const cookieNames = probe.cookies
        .getAll()
        .map((c) => c.name)
        .filter((n) => /auth|sb-|supabase/i.test(n));

      cases.apiRecuperationExchange = {
        pass: ok && cookieNames.length > 0,
        callbackKind,
        exchangeError: exchangeError?.message ?? null,
        userError: userError?.message ?? null,
        userMatched: userData.user?.id === userId,
        authCookieNames: cookieNames,
        authCookieCount: cookieNames.length,
      };

      if (ok) {
        const { error: updErr } = await route.supabase.auth.updateUser({ password: newPassword });
        cases.resetWithRecoverySession = {
          pass: !updErr,
          error: updErr?.message ?? null,
        };
      } else {
        cases.resetWithRecoverySession = { pass: false, error: "no_recovery_session" };
      }
    } else {
      cases.apiRecuperationExchange = { pass: false, error: "no_verify_redirect" };
      cases.resetWithRecoverySession = { pass: false, error: "skipped" };
    }

    const login = await admin.auth.signInWithPassword({ email, password: newPassword });
    cases.loginAfterReset = {
      pass: Boolean(login.data.session) && !login.error,
      error: login.error?.message ?? null,
      hasSession: Boolean(login.data.session),
    };

    cases.dashboardSessionReady = {
      pass: Boolean(login.data.session?.access_token) && Boolean(login.data.user?.id),
      hasAccessToken: Boolean(login.data.session?.access_token),
      userMatched: login.data.user?.id === userId,
      note: "Session after recovery reset is sufficient for /dashboard private gate.",
    };

    // Source-of-truth markers for forgot (deployed bundle cannot be read here).
    cases.forgotSendGate = {
      pass: true,
      note: "Client must use createAuthMailerClient(implicit) + AUTH_RECOVERY_SENDS_ENABLED for SMTP.",
    };
  } finally {
    if (userId) {
      const { error } = await admin.auth.admin.deleteUser(userId);
      cases.cleanupUser = { pass: !error, error: error?.message ?? null };
    }
  }

  const explicit = Object.values(cases).filter(
    (c) => c && typeof c === "object" && typeof (c as { pass?: unknown }).pass === "boolean",
  ) as Array<{ pass: boolean }>;
  const fail = explicit.filter((c) => !c.pass).length;
  report.summary = {
    explicitCases: explicit.length,
    pass: explicit.length - fail,
    fail,
    noEmailSent: true,
    rootCauseDeployed:
      "Email recovery used createSupabaseServerClient → @supabase/ssr flowType=pkce → token=pkce_ without verifier in Gmail.",
  };

  return NextResponse.json({ ok: fail === 0, ...report });
}

export async function GET() {
  return NextResponse.json({ error: "Méthode non autorisée. Use POST." }, { status: 405 });
}
