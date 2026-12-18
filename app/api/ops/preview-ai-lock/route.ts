import { isPreviewAiSpendLocked, mustSimulateAiProvider } from "@/lib/ai/runtime";
import { connection } from "next/server";
import { NextResponse } from "next/server";

/**
 * Read-only Preview lock probe. Never calls a provider and never returns secrets.
 */
export async function GET() {
  await connection();
  if ((process.env.VERCEL_ENV ?? "").trim() !== "preview" && !isPreviewAiSpendLocked()) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  return NextResponse.json({
    previewAiSpendLocked: isPreviewAiSpendLocked(),
    simulateProvider: mustSimulateAiProvider(),
    liveOpenAiAllowed: false,
  });
}
