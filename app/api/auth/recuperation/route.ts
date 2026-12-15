import {
  hasQueryAuthCredential,
  isSignupAuthType,
  parseRecuperationSearch,
  recuperationDestinationPath,
  resolveOtpType,
} from "@/lib/auth/recuperation";
import { createSupabaseRouteClient } from "@/lib/supabase/route";
import { NextResponse } from "next/server";

/**
 * Completes PKCE (`code`) or `token_hash` Auth callbacks with cookies on the response.
 * Hash/implicit tokens are handled only in the browser page (never sent here).
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = parseRecuperationSearch(url.searchParams);
  const type = parsed.type;
  const fail = () =>
    NextResponse.redirect(new URL(recuperationDestinationPath({ type, ok: false }), url.origin));

  if (!hasQueryAuthCredential(parsed)) {
    return fail();
  }

  const route = await createSupabaseRouteClient();
  if (!route) {
    return fail();
  }

  const { error } = parsed.code
    ? await route.supabase.auth.exchangeCodeForSession(parsed.code)
    : await route.supabase.auth.verifyOtp({
        token_hash: parsed.tokenHash ?? "",
        type: resolveOtpType(type, isSignupAuthType(type) ? "signup" : "recovery"),
      });

  if (error) {
    return route.applyCookies(fail());
  }

  const { data, error: userError } = await route.supabase.auth.getUser();
  if (userError || !data.user) {
    return route.applyCookies(fail());
  }

  const okPath = recuperationDestinationPath({ type, ok: true });
  return route.applyCookies(NextResponse.redirect(new URL(okPath, url.origin)));
}
