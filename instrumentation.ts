export async function register() {
  if (process.env.NEXT_RUNTIME === "edge") return;
  if ((process.env.NEXT_PHASE ?? "").includes("build")) return;
  const { isPreviewAiSpendLocked } = await import("./lib/ai/runtime.ts");
  if (!isPreviewAiSpendLocked()) return;
  const { installPreviewOpenAiFetchLock } = await import("./lib/ai/preview-fetch-lock.ts");
  installPreviewOpenAiFetchLock();
}
