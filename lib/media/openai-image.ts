import { openaiFetch } from "../ai/openai-gateway.ts";
import { isPreviewAiSpendLocked, mustSimulateAiProvider } from "../ai/runtime.ts";
import { simulatedPngBytes } from "../ai/simulate.ts";
import type { OpenAIImageSize } from "./image-formats.ts";

const MODEL = "gpt-image-2.5-flare";
/** Rendering quality — high improves realism vs medium; xhigh/max left opt-in (higher spend). */
const QUALITY = "high";
/**
 * Planning effort (Flare/Sunburst). Omitted by default: some org/API builds reject
 * an explicit `complexity` on Flare with 400 ("not supported for this image model").
 * Docs default omitted complexity to high when the field is accepted.
 */
const COMPLEXITY: "low" | "medium" | "high" | null = null;

export function isImageProviderConfigured() {
  if (isPreviewAiSpendLocked()) return true;
  const key = process.env.OPENAI_API_KEY?.trim() ?? "";
  return key.length >= 20;
}

type OpenAIImagesResponse = {
  data?: Array<{ b64_json?: string; url?: string }>;
  error?: { code?: string; message?: string; type?: string };
};

function imageProviderErrorMessage(data: OpenAIImagesResponse) {
  const code = data.error?.code ?? "";
  const type = data.error?.type ?? "";
  const message = (data.error?.message ?? "").toLowerCase();
  if (code === "credit_balance_exhausted" || code === "insufficient_quota") {
    return "Le compte OpenAI n'a plus de crédits pour générer des images.";
  }
  if (code === "invalid_api_key" || message.includes("incorrect api key")) {
    return "La clé OpenAI configurée sur le serveur est invalide.";
  }
  if (code === "rate_limit_exceeded" || type === "rate_limit_error") {
    return "OpenAI Images est temporairement saturé. Réessayez dans un instant.";
  }
  if (code === "billing_hard_limit_reached") {
    return "La limite de facturation OpenAI est atteinte. Aucun quota image n'a été consommé.";
  }
  if (message.includes("safety") || message.includes("moderation") || code === "content_policy_violation") {
    return "Le brief a été refusé par la modération. Reformulez la description, puis réessayez.";
  }
  if (code === "model_not_found" || (message.includes("model") && message.includes("not found"))) {
    return "Le modèle d'images OpenAI est indisponible. Aucun quota n'a été consommé.";
  }
  if (message.includes("organization must be verified") || message.includes("verify your organization")) {
    return "L'organisation OpenAI doit être vérifiée pour ce modèle. Aucun quota n'a été consommé.";
  }
  if (message.includes("unknown parameter") || code === "unknown_parameter") {
    return "Paramètre OpenAI Images non supporté. Aucun quota n'a été consommé.";
  }
  // Keep a short sanitized hint for ops (never include API keys).
  const hint = (data.error?.message ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (hint) {
    return `La génération d'image a échoué (${hint}). Aucun quota n'a été consommé.`;
  }
  return "La génération d'image a échoué. Aucun quota n'a été consommé.";
}

export async function generateOpenAIImage(input: {
  prompt: string;
  size: OpenAIImageSize;
}): Promise<{ ok: true; bytes: Buffer; mime: "image/png" } | { ok: false; error: string; status: number }> {
  if (mustSimulateAiProvider()) {
    return { ok: true, bytes: simulatedPngBytes(), mime: "image/png" };
  }

  const apiKey = process.env.OPENAI_API_KEY?.trim() ?? "";
  if (apiKey.length < 20) {
    return {
      ok: false,
      error: "Aucun fournisseur d'images n'est configuré. Aucun quota n'a été consommé.",
      status: 503,
    };
  }

  let response: Response;
  try {
    response = await openaiFetch("/v1/images/generations", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        prompt: input.prompt.slice(0, 32000),
        size: input.size,
        quality: QUALITY,
        ...(COMPLEXITY ? { complexity: COMPLEXITY } : {}),
        output_format: "png",
      }),
    });
  } catch {
    return {
      ok: false,
      error: "Impossible de joindre OpenAI Images. Aucun quota n'a été consommé.",
      status: 502,
    };
  }

  const data = (await response.json().catch(() => ({}))) as OpenAIImagesResponse;
  if (!response.ok) {
    return {
      ok: false,
      error: imageProviderErrorMessage(data),
      status: response.status >= 400 && response.status < 600 ? response.status : 502,
    };
  }

  const b64 = data.data?.[0]?.b64_json;
  if (!b64) {
    return {
      ok: false,
      error: "OpenAI n'a renvoyé aucune image. Aucun quota n'a été consommé.",
      status: 502,
    };
  }

  try {
    const bytes = Buffer.from(b64, "base64");
    if (bytes.length < 100) {
      return {
        ok: false,
        error: "Image OpenAI invalide. Aucun quota n'a été consommé.",
        status: 502,
      };
    }
    return { ok: true, bytes, mime: "image/png" };
  } catch {
    return {
      ok: false,
      error: "Décodage de l'image impossible. Aucun quota n'a été consommé.",
      status: 502,
    };
  }
}
