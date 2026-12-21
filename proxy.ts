import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isStripeWebhookPath, shouldRejectQueryBypass } from "@/lib/ops/webhook-bypass-lock";
import { localAccountsAllowed } from "@/lib/server/local-accounts";
import { verifySession } from "@/lib/server/store";
import { publicSupabaseConfig } from "@/lib/supabase/config";

function withPathnameHeader(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(
    "x-commercia-pathname",
    `${request.nextUrl.pathname}${request.nextUrl.search}`,
  );
  return requestHeaders;
}

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Query bypass x-vercel-protection-bypass is reserved for the Stripe webhook path.
  if (shouldRejectQueryBypass(pathname, request.nextUrl.searchParams)) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  if (isStripeWebhookPath(pathname)) {
    return NextResponse.next({
      request: { headers: withPathnameHeader(request) },
    });
  }

  if (localAccountsAllowed()) {
    const localToken = request.cookies.get("commercia_session")?.value;
    if (localToken && verifySession(localToken)) {
      return NextResponse.next({
        request: { headers: withPathnameHeader(request) },
      });
    }
  }

  const config = publicSupabaseConfig();
  if (!config) {
    const url = request.nextUrl.clone();
    url.pathname = "/connexion";
    url.search = "";
    url.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(url);
  }

  const requestHeaders = withPathnameHeader(request);
  let response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const cookie of cookiesToSet) request.cookies.set(cookie.name, cookie.value);
        response = NextResponse.next({
          request: { headers: withPathnameHeader(request) },
        });
        for (const cookie of cookiesToSet) response.cookies.set(cookie.name, cookie.value, cookie.options);
      },
    },
  });
  const { data } = await supabase.auth.getUser();
  if (data.user) return response;

  const url = request.nextUrl.clone();
  url.pathname = "/connexion";
  url.search = "";
  url.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/creations/:path*",
    "/parametres/:path*",
    "/outils/:path*",
    "/marketing/:path*",
    "/etablissements/:path*",
    "/retours/:path*",
    "/studio",
    "/studio/:path*",
    "/intelligence",
    "/intelligence/:path*",
    "/business",
    "/business/:path*",
    "/api/billing/webhook",
  ],
};
