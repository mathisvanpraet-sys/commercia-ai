import { accountContext } from "@/lib/server/account-source";
import { deleteCreation } from "@/lib/server/store";
import { NextResponse } from "next/server";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const context = await accountContext();
  if (context.kind === "none") return NextResponse.json({ error: "Connectez-vous." }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id) && context.kind === "supabase") {
    return NextResponse.json({ error: "Création introuvable." }, { status: 404 });
  }

  if (context.kind === "local") {
    const removed = deleteCreation(context.localUser.id, id);
    if (!removed) return NextResponse.json({ error: "Création introuvable." }, { status: 404 });
    return NextResponse.json({ ok: true });
  }

  const { data, error } = await context.supabase.from("creations").delete().eq("id", id).select("id");
  if (error) return NextResponse.json({ error: "Suppression impossible." }, { status: 400 });
  if (!data?.length) return NextResponse.json({ error: "Création introuvable." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
