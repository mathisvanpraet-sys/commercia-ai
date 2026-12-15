import { randomUUID } from "node:crypto";
import type { VideoCreateInput, VideoFormatId, VideoJob, VideoProvider } from "./video-provider.ts";
import { isVideoLiveEnabled } from "./video-provider.ts";

/** In-process metadata so getJob can restore format/prompt after remote poll. */
const openAiJobMeta = new Map<
  string,
  { format: VideoFormatId; prompt: string; durationSeconds?: number; createdAt: string }
>();

/**
 * OpenAI video provider adapter.
 * Without VIDEO_LIVE_ENABLED=1: creates a failed/blocked job descriptor — no HTTP call, no spend.
 * With live flag: calls OpenAI Videos API when available (still Preview-only by ops policy).
 */
export function createOpenAIVideoProvider(): VideoProvider {
  return {
    id: "openai",
    async createJob(input: VideoCreateInput): Promise<VideoJob> {
      const now = new Date().toISOString();
      const id = randomUUID();
      if (!isVideoLiveEnabled()) {
        return {
          id,
          status: "failed",
          format: input.format,
          prompt: input.prompt.slice(0, 2000),
          provider: "openai",
          createdAt: now,
          updatedAt: now,
          liveBilled: false,
          error:
            "Génération vidéo OpenAI désactivée (VIDEO_LIVE_ENABLED≠1). Aucun appel payant n'a été effectué.",
        };
      }

      const key = process.env.VIDEO_OPENAI_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim();
      if (!key) {
        return {
          id,
          status: "failed",
          format: input.format,
          prompt: input.prompt.slice(0, 2000),
          provider: "openai",
          createdAt: now,
          updatedAt: now,
          liveBilled: false,
          error: "Clé OpenAI vidéo absente.",
        };
      }

      // Official Videos API surface evolves — keep a single guarded fetch point.
      // If the endpoint is unavailable for the org, fail closed without inventing a file.
      try {
        const response = await fetch("https://api.openai.com/v1/videos", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: process.env.VIDEO_OPENAI_MODEL?.trim() || "sora-2",
            prompt: input.prompt.slice(0, 2000),
            size:
              input.format === "9:16"
                ? "720x1280"
                : input.format === "1:1"
                  ? "1024x1024"
                  : "1280x720",
            seconds: String(Math.min(12, Math.max(4, input.durationSeconds ?? 5))),
          }),
        });
        const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
        if (!response.ok) {
          return {
            id,
            status: "failed",
            format: input.format,
            prompt: input.prompt.slice(0, 2000),
            provider: "openai",
            createdAt: now,
            updatedAt: now,
            liveBilled: false,
            error:
              typeof data.error === "object" &&
              data.error &&
              typeof (data.error as { message?: string }).message === "string"
                ? (data.error as { message: string }).message.slice(0, 300)
                : `OpenAI vidéo HTTP ${response.status}`,
          };
        }
        const remoteId = typeof data.id === "string" ? data.id : id;
        openAiJobMeta.set(remoteId, {
          format: input.format,
          prompt: input.prompt.slice(0, 2000),
          durationSeconds: input.durationSeconds ?? 5,
          createdAt: now,
        });
        return {
          id: remoteId,
          status: "processing",
          format: input.format,
          prompt: input.prompt.slice(0, 2000),
          provider: "openai",
          createdAt: now,
          updatedAt: now,
          liveBilled: true,
          durationSeconds: input.durationSeconds ?? 5,
        };
      } catch {
        return {
          id,
          status: "failed",
          format: input.format,
          prompt: input.prompt.slice(0, 2000),
          provider: "openai",
          createdAt: now,
          updatedAt: now,
          liveBilled: false,
          error: "Échec réseau fournisseur vidéo.",
        };
      }
    },
    async getJob(id: string): Promise<VideoJob | null> {
      if (!isVideoLiveEnabled()) return null;
      const key = process.env.VIDEO_OPENAI_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim();
      if (!key) return null;
      try {
        const response = await fetch(`https://api.openai.com/v1/videos/${encodeURIComponent(id)}`, {
          headers: { Authorization: `Bearer ${key}` },
        });
        if (!response.ok) return null;
        const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
        const statusRaw = typeof data.status === "string" ? data.status : "processing";
        const status =
          statusRaw === "completed"
            ? "completed"
            : statusRaw === "failed"
              ? "failed"
              : statusRaw === "queued"
                ? "queued"
                : "processing";
        const meta = openAiJobMeta.get(id);
        // Completed remote jobs still need a Storage upload before debitable save.
        // Do not invent a playable URL — leave videoPath unset until egress is wired.
        return {
          id,
          status,
          format: meta?.format ?? "9:16",
          prompt: meta?.prompt ?? "",
          provider: "openai",
          createdAt: meta?.createdAt ?? nowIso(data.created_at),
          updatedAt: new Date().toISOString(),
          liveBilled: true,
          durationSeconds: meta?.durationSeconds,
          error: typeof data.error === "string" ? data.error : undefined,
          videoPath: null,
        };
      } catch {
        return null;
      }
    },
  };
}

function nowIso(raw: unknown) {
  if (typeof raw === "number") return new Date(raw * 1000).toISOString();
  if (typeof raw === "string") return raw;
  return new Date().toISOString();
}
