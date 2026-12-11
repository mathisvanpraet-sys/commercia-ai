import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    { error: "Seul un administrateur peut modifier l'offre." },
    { status: 403 }
  );
}
