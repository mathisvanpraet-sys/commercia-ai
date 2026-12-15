import { claimIpRateLimit, clientIpFromRequest } from "@/lib/server/ip-rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const ip = clientIpFromRequest(request);
  if (!claimIpRateLimit(`contact:${ip}`, 5, 600)) {
    return NextResponse.json(
      { error: "Trop de messages. Réessayez dans quelques minutes." },
      { status: 429 },
    );
  }

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (name.length < 2 || name.length > 80) {
    return NextResponse.json({ error: "Indiquez votre nom." }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Indiquez un e-mail valide." }, { status: 400 });
  }
  if (message.length < 10 || message.length > 1000) {
    return NextResponse.json({ error: "Écrivez un message de 10 à 1000 caractères." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "L'enregistrement du message est indisponible." }, { status: 503 });
  }

  const { error } = await supabase.rpc("submit_contact_message", {
    p_name: name,
    p_email: email,
    p_message: message,
  });
  if (error) {
    console.error(error.code ?? "contact_error");
    const missing = error.code === "PGRST202" || (error.message ?? "").toLowerCase().includes("could not find");
    return NextResponse.json(
      {
        error: missing
          ? "Le message n'a pas été enregistré. L'enregistrement Supabase n'est pas encore installé."
          : "Le message n'a pas pu être enregistré.",
      },
      { status: 503 }
    );
  }

  return NextResponse.json({
    ok: true,
    notice: "Message enregistré. Aucun e-mail n'est envoyé tant qu'une adresse d'assistance n'est pas choisie.",
  });
}
