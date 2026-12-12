import { localAccountsAllowed } from "@/lib/server/local-accounts";
import { confirmEmail } from "@/lib/server/store";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  // Legacy local-token confirmation: development only (C5).
  if (!localAccountsAllowed()) {
    return NextResponse.json(
      { error: "Cette confirmation locale n'est pas disponible. Utilisez le lien reçu par e-mail." },
      { status: 404 }
    );
  }

  const body = await request.json().catch(() => null);
  const token = typeof body?.token === "string" ? body.token : "";
  const ok = confirmEmail(token);
  if (!ok) {
    return NextResponse.json({ error: "Ce lien est invalide ou a expiré." }, { status: 400 });
  }
  return NextResponse.json({ message: "Adresse e-mail confirmée." });
}
