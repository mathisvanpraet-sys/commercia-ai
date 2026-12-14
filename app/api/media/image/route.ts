import { assertToolCallable } from "@/lib/billing/plan-access";
import { accountContext } from "@/lib/server/account-source";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { NextResponse } from "next/server";

/**
 * Image generation entry (V2).
 * Refuses non-operational tools and missing providers without consuming quota.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const tool = typeof body?.tool === "string" ? body.tool.trim() : "visuels";

  const context = await accountContext();
  if (context.kind === "none") {
    return NextResponse.json({ error: "Connectez-vous pour générer un visuel." }, { status: 401 });
  }

  if (context.kind === "local") {
    const gate = assertToolCallable(context.localUser.plan, tool);
    if (!gate.ok) {
      return NextResponse.json(
        {
          error:
            gate.reason === "not_operational"
              ? "La génération d'images n'est pas encore opérationnelle."
              : "Votre offre ne permet pas cet outil image.",
        },
        { status: gate.reason === "not_operational" ? 503 : 403 },
      );
    }
    return NextResponse.json(
      { error: "Aucun fournisseur d'images n'est configuré. Aucun quota n'a été consommé." },
      { status: 503 },
    );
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
              ? "La génération d'images n'est pas encore opérationnelle. Aucun quota n'a été consommé."
              : "Votre offre ne permet pas cet outil image.",
        },
        { status: gate.reason === "not_operational" ? 503 : 403 },
      );
    }
  }

  return NextResponse.json(
    { error: "Aucun fournisseur d'images n'est configuré. Aucun quota n'a été consommé." },
    { status: 503 },
  );
}
