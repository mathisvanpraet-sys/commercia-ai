import { isPreviewAiSpendLocked, mustSimulateAiProvider } from "@/lib/ai/runtime";
import { authorizeCronRequest } from "@/lib/billing/cron-auth";
import { connection } from "next/server";
import { NextResponse } from "next/server";

/**
 * Read-only Preview lock probe. Never calls a provider and never returns secrets.
 * Requires CRON_SECRET like the other ops diagnostics.
 */
export async function GET(request: Request) {
  await connection();
  if (!authorizeCronRequest(request)) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }
  if ((process.env.VERCEL_ENV ?? "").trim() !== "preview" && !isPreviewAiSpendLocked()) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  return NextResponse.json({
    previewAiSpendLocked: isPreviewAiSpendLocked(),
    simulateProvider: mustSimulateAiProvider(),
    liveOpenAiAllowed: false,
  });
}
