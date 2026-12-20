import { parseVideoContent } from "@/lib/media/video-content";
import { deleteCreationVideo } from "@/lib/media/video-storage";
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

  const { data: existing } = await context.supabase
    .from("creations")
    .select("id, content, user_id")
    .eq("id", id)
    .eq("user_id", context.authUser.id)
    .maybeSingle();
  if (!existing || existing.user_id !== context.authUser.id) {
    return NextResponse.json({ error: "Création introuvable." }, { status: 404 });
  }

  const video = parseVideoContent(existing.content ?? "");
  const { data, error } = await context.supabase
    .from("creations")
    .delete()
    .eq("id", id)
    .eq("user_id", context.authUser.id)
    .select("id");
  if (error) return NextResponse.json({ error: "Suppression impossible." }, { status: 400 });
  if (!data?.length) return NextResponse.json({ error: "Création introuvable." }, { status: 404 });

  if (video?.videoPath) {
    await deleteCreationVideo(video.videoPath, context.authUser.id);
  }
  return NextResponse.json({ ok: true });
}
