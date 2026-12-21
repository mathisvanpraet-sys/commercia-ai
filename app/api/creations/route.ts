import { accountContext } from "@/lib/server/account-source";
import { listCreations } from "@/lib/server/store";
import { parseImageContent } from "@/lib/media/image-content";
import { signCreationImageUrl } from "@/lib/media/image-storage";
import { parseVideoContent } from "@/lib/media/video-content";
import { signCreationVideoUrl } from "@/lib/media/video-storage";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";

const tools = new Set([
  "instagram",
  "facebook",
  "descriptions",
  "publications",
  "promotions",
  "tiktok",
  "calendrier",
  "assistant",
  "visuels",
  "plv",
  "avis",
  "videos",
  "shopify",
]);

async function enrichCreation(
  creation: {
    id: string;
    tool: string;
    title: string;
    content: string;
    demo: boolean;
    createdAt: string;
  },
  supabase?: SupabaseClient,
  ownerUserId?: string,
) {
  const video = parseVideoContent(creation.content);
  if (video) {
    let videoUrl: string | null = null;
    if (video.videoPath && supabase) {
      videoUrl = await signCreationVideoUrl(supabase, video.videoPath, { ownerUserId });
    }
    return {
      ...creation,
      kind: "video" as const,
      imageUrl: null,
      videoUrl,
      downloadable: Boolean(videoUrl),
      content: "[video]",
    };
  }

  const image = parseImageContent(creation.content);
  if (!image) {
    return { ...creation, kind: "text" as const, imageUrl: null, videoUrl: null };
  }
  let imageUrl: string | null = image.dataUrl ?? null;
  if (!imageUrl && image.path && supabase) {
    imageUrl = await signCreationImageUrl(supabase, image.path, { ownerUserId });
  }
  return {
    ...creation,
    kind: "image" as const,
    imageUrl,
    videoUrl: null,
    // Avoid shipping raw storage JSON / huge data URLs twice in list UIs.
    content: image.dataUrl ? "[image]" : creation.content,
  };
}

export async function GET(request: Request) {
  const context = await accountContext();
  if (context.kind === "none") return NextResponse.json({ error: "Connectez-vous." }, { status: 401 });
  const requested = new URL(request.url).searchParams.get("tool") ?? "";
  const tool = tools.has(requested) ? requested : undefined;

  if (context.kind === "local") {
    const creations = await Promise.all(
      listCreations(context.localUser.id, tool).map((creation) =>
        enrichCreation({
          id: creation.id,
          tool: creation.tool,
          title: creation.title,
          content: creation.content,
          demo: creation.demo,
          createdAt: creation.createdAt,
        }),
      ),
    );
    return NextResponse.json({ creations });
  }

  let query = context.supabase
    .from("creations")
    .select("id, tool, title, content, demo, created_at")
    .eq("user_id", context.authUser.id)
    .order("created_at", { ascending: false })
    .limit(40);
  if (tool) query = query.eq("tool", tool);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: "Lecture des créations impossible." }, { status: 500 });

  const ownerUserId = context.authUser.id;
  const creations = await Promise.all(
    (data ?? []).map((creation) =>
      enrichCreation(
        {
          id: creation.id,
          tool: creation.tool,
          title: creation.title,
          content: creation.content,
          demo: creation.demo,
          createdAt: creation.created_at,
        },
        context.supabase,
        ownerUserId,
      ),
    ),
  );

  return NextResponse.json({ creations });
}
