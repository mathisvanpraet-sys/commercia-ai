import { ACCOUNT_DELETE_PHRASE, deleteSupabaseAccountData } from "@/lib/server/account-deletion";
import { accountContext } from "@/lib/server/account-source";
import { claimIpRateLimit, clientIpFromRequest } from "@/lib/server/ip-rate-limit";
import { assertAccountDeleteAllowed } from "@/lib/server/org-account-guards";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { createSupabaseRouteClient } from "@/lib/supabase/route";
import { NextResponse } from "next/server";

/**
 * POST /api/account/delete
 * Requires exact confirmation phrase. Preview / authenticated users only.
 * Does not contact Stripe Live. Does not erase stripe_events.
 */
export async function POST(request: Request) {
  const ip = clientIpFromRequest(request);
  if (!claimIpRateLimit(`account:delete:${ip}`, 5, 3600)) {
    return NextResponse.json({ error: "Trop de tentatives. Réessayez plus tard." }, { status: 429 });
  }
  const body = await request.json().catch(() => null);
  const confirmation = typeof body?.confirmation === "string" ? body.confirmation.trim() : "";
  if (confirmation !== ACCOUNT_DELETE_PHRASE) {
    return NextResponse.json(
      {
        error: `Pour confirmer, saisissez exactement : ${ACCOUNT_DELETE_PHRASE}`,
      },
      { status: 400 },
    );
  }

  const context = await accountContext();
  if (context.kind === "none") {
    return NextResponse.json({ error: "Connectez-vous pour supprimer votre compte." }, { status: 401 });
  }

  if (context.kind === "local") {
    return NextResponse.json(
      {
        error:
          "La suppression automatique concerne les comptes Supabase. En mode local de développement, effacez le compte manuellement.",
      },
      { status: 400 },
    );
  }

  const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
  if ("account" in loaded && loaded.account.isAdmin) {
    return NextResponse.json(
      {
        error:
          "Les comptes administrateur de test ne peuvent pas être supprimés par cette voie. Utilisez un compte client Preview.",
      },
      { status: 403 },
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Suppression indisponible : client administratif non configuré." },
      { status: 503 },
    );
  }

  const orgGate = await assertAccountDeleteAllowed(admin, context.authUser.id);
  if (!orgGate.ok) {
    return NextResponse.json({ error: orgGate.error }, { status: orgGate.status });
  }

  const result = await deleteSupabaseAccountData({
    admin,
    userId: context.authUser.id,
  });

  if (!result.ok) {
    console.error(
      JSON.stringify({
        scope: "account.delete",
        event: "failed",
        notes: result.notes,
      }),
    );
    return NextResponse.json({ error: result.error }, { status: 500 });
  }

  console.info(
    JSON.stringify({
      scope: "account.delete",
      event: "ok",
      // lengths only — never log email
      noteCount: result.notes.length,
    }),
  );

  const route = await createSupabaseRouteClient();
  if (route) {
    await route.supabase.auth.signOut();
    const response = NextResponse.json({
      ok: true,
      message:
        "Compte supprimé. Les événements de facturation Stripe sont conservés pour obligations légales. Annulez tout abonnement restant via le portail si besoin.",
      legalNote:
        "Les preuves de paiement et identifiants Stripe peuvent être conservés séparément. Validation juridique recommandée avant ouverture au public.",
    });
    return route.applyCookies(response);
  }

  return NextResponse.json({ ok: true });
}
