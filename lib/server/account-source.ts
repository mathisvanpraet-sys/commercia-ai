import { NextResponse } from "next/server";
import type { Account } from "@/lib/account";
import { localAccountsAllowed } from "@/lib/server/local-accounts";
import { withPreviewSimulation } from "@/lib/server/preview-account";
import { currentUser } from "@/lib/server/session";
import { publicUser } from "@/lib/server/store";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function accountContext() {
  const supabase = await createSupabaseServerClient();
  const authUser = supabase ? (await supabase.auth.getUser()).data.user : null;
  if (supabase && authUser) return { kind: "supabase" as const, supabase, authUser };
  if (localAccountsAllowed()) {
    const localUser = await currentUser();
    if (localUser) return { kind: "local" as const, localUser };
  }
  return { kind: "none" as const };
}

export function accountResponse(result: { account: Account } | { error: string; status: number }) {
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ account: withPreviewSimulation(result.account) });
}

export function localAccount(user: Parameters<typeof publicUser>[0]) {
  return NextResponse.json({ account: withPreviewSimulation(publicUser(user)) });
}
