/**
 * Single egress for OpenAI HTTP. Live calls stay here.
 * Preview and strict test mode never leave the process.
 * Never log request headers or API keys.
 */

import { isPreviewAiSpendLocked, mustSimulateAiProvider } from "./runtime.ts";
import { simulatedOpenAiHttp } from "./simulate.ts";

const OPENAI_ORIGIN = "https://api.openai.com";

export function openaiProviderUrl(pathOrUrl: string): string {
  const url = pathOrUrl.startsWith("https://")
    ? pathOrUrl
    : `${OPENAI_ORIGIN}${pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`}`;
  if (!url.startsWith(`${OPENAI_ORIGIN}/`)) {
    throw new Error("OpenAI gateway refused a non-provider URL.");
  }
  return url;
}

export async function openaiFetch(pathOrUrl: string, init?: RequestInit): Promise<Response> {
  const url = openaiProviderUrl(pathOrUrl);
  // Preview lock is independent of AI_TEST_MODE and of any client-supplied flag.
  if (isPreviewAiSpendLocked() || mustSimulateAiProvider()) {
    return simulatedOpenAiHttp(url, init);
  }
  return fetch(url, init);
}
