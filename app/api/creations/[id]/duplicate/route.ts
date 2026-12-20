import { accountContext } from "@/lib/server/account-source";
import { addCreation, findUser, listCreations } from "@/lib/server/store";
import {
  EMAIL_UNVERIFIED_ERROR,
  isEmailVerifiedForPaidAction,
} from "@/lib/server/email-verified";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { NextResponse } from "next/server";

/**
 * Duplicate an owned creation (text or image metadata).
 * Uses service role insert after ownership check — no new SQL required.
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const context = await accountContext();
  if (context.kind === "none") {
    return NextResponse.json({ error: "Connectez-vous." }, { status: 401 });
  }

  const { id } = await params;
  if (!id) {
    return NextResponse.json({ error: "Création introuvable." }, { status: 404 });
  }

  if (context.kind === "local") {
    const user = findUser(context.localUser.id);
    if (!user) return NextResponse.json({ error: "Compte introuvable." }, { status: 404 });
    const source = listCreations(user.id).find((item) => item.id === id);
    if (!source) return NextResponse.json({ error: "Création introuvable." }, { status: 404 });
    const copy = addCreation({
      userId: user.id,
      tool: source.tool,
      title: `${source.title} (copie)`.slice(0, 400),
      content: source.content,
      demo: source.demo,
    });
    return NextResponse.json({
      creation: {
        id: copy.id,
        tool: copy.tool,
        title: copy.title,
        content: copy.content,
        demo: copy.demo,
        createdAt: copy.createdAt,
      },
    });
  }

  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "Création introuvable." }, { status: 404 });
  }

  const loaded = await ensureSupabaseAccount(context.supabase, context.authUser);
  if ("error" in loaded) {
    return NextResponse.json({ error: loaded.error }, { status: loaded.status });
  }
  if (!isEmailVerifiedForPaidAction(loaded.account)) {
    return NextResponse.json({ error: EMAIL_UNVERIFIED_ERROR }, { status: 403 });
  }

  const { data: source, error: readError } = await context.supabase
    .from("creations")
    .select("id, tool, title, content, demo")
    .eq("id", id)
    .eq("user_id", context.authUser.id)
    .maybeSingle();

  if (readError || !source) {
    return NextResponse.json({ error: "Création introuvable." }, { status: 404 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Duplication indisponible (service role manquant)." },
      { status: 503 },
    );
  }

  const title = `${source.title} (copie)`.slice(0, 400);
  const { data: inserted, error: insertError } = await admin
    .from("creations")
    .insert({
      user_id: context.authUser.id,
      tool: source.tool,
      title,
      content: source.content,
      demo: source.demo,
    })
    .select("id, tool, title, content, demo, created_at")
    .single();

  if (insertError || !inserted) {
    console.error("creation_duplicate_failed", (insertError?.message ?? "").slice(0, 180));
    return NextResponse.json({ error: "Duplication impossible." }, { status: 400 });
  }

  return NextResponse.json({
    creation: {
      id: inserted.id,
      tool: inserted.tool,
      title: inserted.title,
      content: inserted.content,
      demo: inserted.demo,
      createdAt: inserted.created_at,
    },
  });
}
