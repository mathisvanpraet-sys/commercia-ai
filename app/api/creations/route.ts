import { accountContext } from "@/lib/server/account-source";
import { listCreations } from "@/lib/server/store";
import { NextResponse } from "next/server";

const tools = new Set([
  "instagram",
  "facebook",
  "descriptions",
  "publications",
  "promotions",
  "tiktok",
  "calendrier",
  "assistant",
]);

export async function GET(request: Request) {
  const context = await accountContext();
  if (context.kind === "none") return NextResponse.json({ error: "Connectez-vous." }, { status: 401 });
  const requested = new URL(request.url).searchParams.get("tool") ?? "";
  const tool = tools.has(requested) ? requested : undefined;

  if (context.kind === "local") {
    return NextResponse.json({ creations: listCreations(context.localUser.id, tool) });
  }

  let query = context.supabase
    .from("creations")
    .select("id, tool, title, content, demo, created_at")
    .order("created_at", { ascending: false })
    .limit(40);
  if (tool) query = query.eq("tool", tool);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: "Lecture des créations impossible." }, { status: 500 });
  return NextResponse.json({
    creations: (data ?? []).map((creation) => ({
      id: creation.id,
      tool: creation.tool,
      title: creation.title,
      content: creation.content,
      demo: creation.demo,
      createdAt: creation.created_at,
    })),
  });
}
