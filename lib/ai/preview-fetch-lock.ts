/**
 * Defense in depth: on Preview, any leftover fetch to api.openai.com fails closed.
 * The gateway already simulates before fetch; this blocks accidental direct calls.
 * Never logs URLs with query secrets or Authorization headers.
 */

import { isPreviewAiSpendLocked } from "./runtime.ts";

const INSTALLED = Symbol.for("commercia.preview.openai.fetch.lock");

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

export function installPreviewOpenAiFetchLock(): boolean {
  if (!isPreviewAiSpendLocked()) return false;
  const g = globalThis as typeof globalThis & { [INSTALLED]?: boolean };
  if (g[INSTALLED]) return true;
  const original = globalThis.fetch.bind(globalThis);
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    let host = "";
    try {
      host = new URL(requestUrl(input)).hostname.toLowerCase();
    } catch {
      host = "";
    }
    if (host === "api.openai.com") {
      throw new Error("Preview AI spend lock: OpenAI network calls are blocked.");
    }
    return original(input, init);
  }) as typeof fetch;
  g[INSTALLED] = true;
  return true;
}
