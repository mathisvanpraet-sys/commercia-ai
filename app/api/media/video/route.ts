import { assertToolCallable } from "@/lib/billing/plan-access";
import { VIDEO_INTEGRATION } from "@/lib/integrations/upcoming";
import { accountContext } from "@/lib/server/account-source";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { NextResponse } from "next/server";

/**
 * Video generation entry (V2).
 * Never returns a fake completed video. No quota consume without a real provider.
 */
function notConfiguredResponse() {
  return NextResponse.json(
    {
      error: "Aucun fournisseur vidéo n'est configuré. Aucune vidéo factice n'est renvoyée.",
      readiness: {
        status: VIDEO_INTEGRATION.status,
        estimatedSetupCost: VIDEO_INTEGRATION.estimatedSetupCost,
        blockers: VIDEO_INTEGRATION.blockers,
      },
    },
    { status: 503 },
  );
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const tool = typeof body?.tool === "string" ? body.tool.trim() : "videos";

  const context = await accountContext();
  if (context.kind === "none") {
    return NextResponse.json({ error: "Connectez-vous pour générer une vidéo." }, { status: 401 });
  }

  if (context.kind === "local") {
    const gate = assertToolCallable(context.localUser.plan, tool);
    if (!gate.ok) {
      return NextResponse.json(
        {
          error:
            gate.reason === "not_operational"
              ? "La génération vidéo n'est pas encore opérationnelle."
              : "Votre offre ne permet pas cet outil vidéo.",
        },
        { status: gate.reason === "not_operational" ? 503 : 403 },
      );
    }
    return notConfiguredResponse();
  }

  const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
  if ("error" in loaded) {
    return NextResponse.json({ error: loaded.error }, { status: loaded.status });
  }

  if (!loaded.account.isAdmin) {
    const gate = assertToolCallable(loaded.account.plan, tool);
    if (!gate.ok) {
      return NextResponse.json(
        {
          error:
            gate.reason === "not_operational"
              ? "La génération vidéo n'est pas encore opérationnelle. Aucun quota n'a été consommé."
              : "Votre offre ne permet pas cet outil vidéo.",
        },
        { status: gate.reason === "not_operational" ? 503 : 403 },
      );
    }
  }

  return notConfiguredResponse();
}