import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    { error: "Le compteur ne peut pas être remis à zéro depuis le compte." },
    { status: 403 }
  );
}
