import { createSupabaseServerClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const isSignup = type === "signup" || type === "email";
  const destination = new URL(isSignup ? "/connexion" : "/reinitialiser", url.origin);
  if (isSignup) destination.searchParams.set("confirme", "1");

  const supabase = await createSupabaseServerClient();
  if (!supabase || (!code && !tokenHash)) {
    destination.searchParams.set("erreur", "lien");
    return NextResponse.redirect(destination);
  }

  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : await supabase.auth.verifyOtp({
        token_hash: tokenHash ?? "",
        type: isSignup ? "signup" : "recovery",
      });
  if (error) {
    destination.searchParams.set("erreur", "lien");
    destination.searchParams.delete("confirme");
  }
  return NextResponse.redirect(destination);
}
