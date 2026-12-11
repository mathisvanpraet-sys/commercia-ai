import { accountContext, accountResponse, localAccount } from "@/lib/server/account-source";
import { updateUser } from "@/lib/server/store";
import { updateSupabaseProfile } from "@/lib/supabase/account-record";
import { ensureSupabaseAccount } from "@/lib/supabase/ensure-account";
import { NextResponse } from "next/server";

export async function GET() {
  const context = await accountContext();
  if (context.kind === "supabase") {
    return accountResponse(await ensureSupabaseAccount(context.supabase, context.authUser));
  }
  if (context.kind === "local") return localAccount(context.localUser);
  return NextResponse.json({ account: null }, { status: 401 });
}

export async function PATCH(request: Request) {
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : undefined;
  const shopName = typeof body?.shopName === "string" ? body.shopName.slice(0, 80) : undefined;
  const mode = body?.mode === "demo" || body?.mode === "live" ? body.mode : undefined;
  if (name !== undefined && (name.length < 2 || name.length > 80)) {
    return NextResponse.json({ error: "Le nom doit contenir au moins 2 caractères." }, { status: 400 });
  }

  const context = await accountContext();
  if (context.kind === "supabase") {
    return accountResponse(
      await updateSupabaseProfile(context.supabase, context.authUser, { name, shopName, mode })
    );
  }
  if (context.kind !== "local") return NextResponse.json({ error: "Connectez-vous." }, { status: 401 });
  const updated = updateUser(context.localUser.id, { name, shopName, mode });
  if (!updated) return NextResponse.json({ error: "Compte introuvable." }, { status: 404 });
  return localAccount(updated);
}
