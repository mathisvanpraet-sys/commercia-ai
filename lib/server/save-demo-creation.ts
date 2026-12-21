import type { SupabaseClient } from "@supabase/supabase-js";
import { addCreation, type StoredCreation } from "@/lib/server/store";
import { createSupabaseAdminClient } from "@/lib/server/supabase-admin";

export type DemoCreationInput = {
  userId: string;
  tool: string;
  title: string;
  content: string;
};

export type DemoCreationSaved = {
  id: string;
  tool: string;
  title: string;
  content: string;
  demo: true;
  createdAt: string;
};

/**
 * Persist a demo placeholder in `creations` without calling `record_generation`
 * (which always increments `generation_count`).
 *
 * Isolation: `user_id` is always the authenticated owner. Service-role insert
 * is required because authenticated clients only have SELECT/DELETE on
 * `creations` (no INSERT policy) — same pattern as creation duplicate.
 *
 * Future (SQL, not applied here): a SECURITY DEFINER `record_demo_creation`
 * RPC that inserts with `demo=true` and never touches `usage_months`.
 */
function assertOwnerId(userId: string) {
  const id = typeof userId === "string" ? userId.trim() : "";
  if (!id || id.length < 8) {
    throw new Error("demo_creation_owner_required");
  }
  return id;
}

export type DemoPersistSkipReason = "admin_client_missing" | "insert_failed";

/** Safe persist diagnostic. Never includes secrets or row contents. */
export function demoPersistSkipReason(adminPresent: boolean): DemoPersistSkipReason {
  return adminPresent ? "insert_failed" : "admin_client_missing";
}

export async function saveDemoCreationLocal(input: DemoCreationInput): Promise<DemoCreationSaved> {
  const userId = assertOwnerId(input.userId);
  const saved = addCreation({
    userId,
    tool: input.tool,
    title: input.title.slice(0, 400),
    content: input.content.slice(0, 20000),
    demo: true,
  });
  return toSaved(saved);
}

export async function saveDemoCreationSupabase(
  input: DemoCreationInput,
  options?: { admin?: SupabaseClient | null },
): Promise<DemoCreationSaved | null> {
  const userId = assertOwnerId(input.userId);
  const admin = options?.admin === undefined ? createSupabaseAdminClient() : options.admin;
  if (!admin) {
    console.error(
      JSON.stringify({
        scope: "demo.creation",
        event: "save_skipped_no_admin",
        tool: input.tool,
      }),
    );
    return null;
  }

  const title = input.title.slice(0, 400);
  const content = input.content.slice(0, 20000);
  const { data, error } = await admin
    .from("creations")
    .insert({
      user_id: userId,
      tool: input.tool,
      title,
      content,
      demo: true,
    })
    .select("id, tool, title, content, demo, created_at")
    .maybeSingle();

  if (error || !data) {
    console.error(
      JSON.stringify({
        scope: "demo.creation",
        event: "save_failed",
        tool: input.tool,
        code: error?.code ?? null,
        message: error?.message?.slice(0, 160) ?? null,
      }),
    );
    return null;
  }

  return {
    id: data.id,
    tool: data.tool,
    title: data.title,
    content: data.content,
    demo: true,
    createdAt: data.created_at,
  };
}

function toSaved(creation: Omit<StoredCreation, "userId">): DemoCreationSaved {
  return {
    id: creation.id,
    tool: creation.tool,
    title: creation.title,
    content: creation.content,
    demo: true,
    createdAt: creation.createdAt,
  };
}
