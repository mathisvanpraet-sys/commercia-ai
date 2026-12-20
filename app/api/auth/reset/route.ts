import { claimIpRateLimit, clientIpFromRequest } from "@/lib/server/ip-rate-limit";
import { createSupabaseRouteClient } from "@/lib/supabase/route";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const ip = clientIpFromRequest(request);
  if (!claimIpRateLimit(`auth:reset:${ip}`, 10, 3600)) {
    return NextResponse.json(
      { error: "Trop de tentatives. Réessayez plus tard." },
      { status: 429 },
    );
  }
  const body = await request.json().catch(() => null);
  const password = typeof body?.password === "string" ? body.password : "";
  if (password.length < 8 || password.length > 100) {
    return NextResponse.json({ error: "Le mot de passe doit contenir au moins 8 caractères." }, { status: 400 });
  }

  const route = await createSupabaseRouteClient();
  if (!route) {
    return NextResponse.json({ error: "La réinitialisation est indisponible pour le moment." }, { status: 503 });
  }

  const { data } = await route.supabase.auth.getUser();
  if (!data.user) {
    return route.applyCookies(
      NextResponse.json(
        { error: "Ouvrez le lien reçu par e-mail, puis choisissez un nouveau mot de passe." },
        { status: 401 }
      )
    );
  }

  const { error } = await route.supabase.auth.updateUser({ password });
  if (error) {
    return route.applyCookies(
      NextResponse.json({ error: "Le mot de passe n'a pas pu être mis à jour." }, { status: 400 })
    );
  }
  return route.applyCookies(
    NextResponse.json({ message: "Mot de passe mis à jour. Vous pouvez vous connecter." })
  );
}
