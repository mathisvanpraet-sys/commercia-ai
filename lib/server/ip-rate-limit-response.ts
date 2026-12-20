import { NextResponse } from "next/server";
import {
  claimPersistentIpRateLimit,
  clientIpFromRequest,
} from "./ip-rate-limit.ts";

export async function enforceIpRateLimit(
  request: Request,
  bucket: string,
  deniedError: string,
): Promise<NextResponse | null> {
  const ip = clientIpFromRequest(request);
  const claim = await claimPersistentIpRateLimit(bucket, ip);
  if (claim === "allow") return null;
  if (claim === "deny") {
    return NextResponse.json({ error: deniedError }, { status: 429 });
  }
  return NextResponse.json(
    { error: "La limitation de débit persistante n'est pas disponible. Réessayez plus tard." },
    { status: 503 },
  );
}
