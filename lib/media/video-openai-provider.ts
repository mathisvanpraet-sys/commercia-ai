import { randomUUID } from "node:crypto";
import { openaiFetch } from "../ai/openai-gateway.ts";
import {
  isPreviewAiSpendLocked,
  mustSimulateAiProvider,
  videoPreviewBlockedMessage,
} from "../ai/runtime.ts";
import type { VideoCreateInput, VideoFormatId, VideoJob, VideoProvider } from "./video-provider.ts";
import { isVideoLiveEnabled } from "./video-provider.ts";
import { uploadCreationVideo } from "./video-storage.ts";

/** In-process metadata so getJob can restore format/prompt after remote poll. */
const openAiJobMeta = new Map<
  string,
  {
    format: VideoFormatId;
    prompt: string;
    durationSeconds?: number;
    createdAt: string;
    userId?: string;
    storagePath?: string | null;
    cancelled?: boolean;
  }
>();

/**
 * Download completed OpenAI video bytes into private Storage.
 * Only called when VIDEO_LIVE_ENABLED=1 and a completed remote job exists.
 * Never invents a path on failure.
 */
export async function ingestOpenAIVideoToStorage(input: {
  remoteJobId: string;
  userId: string;
  apiKey: string;
}): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  try {
    if (mustSimulateAiProvider()) {
      return { ok: false, error: videoPreviewBlockedMessage() };
    }
    const response = await openaiFetch(
      `/v1/videos/${encodeURIComponent(input.remoteJobId)}/content`,
      { headers: { Authorization: `Bearer ${input.apiKey}` } },
    );
    if (!response.ok) {
      return { ok: false, error: `Téléchargement contenu OpenAI HTTP ${response.status}` };
    }
    const buf = Buffer.from(await response.arrayBuffer());
    return uploadCreationVideo({
      userId: input.userId,
      bytes: buf,
      mime: "video/mp4",
    });
  } catch {
    return { ok: false, error: "Échec téléchargement contenu vidéo OpenAI." };
  }
}

export function bindOpenAIVideoJobUser(jobId: string, userId: string) {
  const meta = openAiJobMeta.get(jobId);
  if (meta) meta.userId = userId.trim();
}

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
      if (!isVideoLiveEnabled() || mustSimulateAiProvider()) {
        return {
          id,
          status: "failed",
          format: input.format,
          prompt: input.prompt.slice(0, 2000),
          provider: "openai",
          createdAt: now,
          updatedAt: now,
          liveBilled: false,
          error: isPreviewAiSpendLocked()
            ? videoPreviewBlockedMessage()
            : mustSimulateAiProvider()
              ? "Mode de test strict : génération vidéo réelle bloquée. Aucun appel payant n'a été effectué."
              : "Génération vidéo OpenAI désactivée (VIDEO_LIVE_ENABLED≠1). Aucun appel payant n'a été effectué.",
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
        const response = await openaiFetch("/v1/videos", {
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
          storagePath: null,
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
      const meta = openAiJobMeta.get(id);
      if (meta?.cancelled) {
        return {
          id,
          status: "cancelled",
          format: meta.format,
          prompt: meta.prompt,
          provider: "openai",
          createdAt: meta.createdAt,
          updatedAt: new Date().toISOString(),
          liveBilled: false,
          durationSeconds: meta.durationSeconds,
          error: "Job annulé avant sauvegarde. Aucun crédit débité.",
          videoPath: null,
        };
      }
      if (!isVideoLiveEnabled() || mustSimulateAiProvider()) return null;
      const key = process.env.VIDEO_OPENAI_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim();
      if (!key) return null;
      try {
        const response = await openaiFetch(`/v1/videos/${encodeURIComponent(id)}`, {
          headers: { Authorization: `Bearer ${key}` },
        });
        if (!response.ok) return null;
        const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
        const statusRaw = typeof data.status === "string" ? data.status : "processing";
        const status: VideoJob["status"] =
          statusRaw === "completed"
            ? "completed"
            : statusRaw === "failed"
              ? "failed"
              : statusRaw === "queued"
                ? "queued"
                : "processing";
        let videoPath: string | null = meta?.storagePath ?? null;
        let error = typeof data.error === "string" ? data.error : undefined;

        // When remote job is completed, ingest once into private Storage (no invented URL).
        if (status === "completed" && !videoPath && meta?.userId) {
          const ingested = await ingestOpenAIVideoToStorage({
            remoteJobId: id,
            userId: meta.userId,
            apiKey: key,
          });
          if (ingested.ok) {
            meta.storagePath = ingested.path;
            videoPath = ingested.path;
          } else {
            // Keep completed but without storage path — save will refuse debit.
            error = ingested.error;
            videoPath = null;
          }
        } else if (status === "completed" && !videoPath) {
          // Marker until userId is bound / ingest runs on next poll after bind.
          videoPath = null;
        }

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
          error,
          videoPath,
          mime: videoPath ? "video/mp4" : undefined,
        };
      } catch {
        return null;
      }
    },
    async cancelJob(id: string) {
      const meta = openAiJobMeta.get(id);
      if (!meta) {
        openAiJobMeta.set(id, {
          format: "9:16",
          prompt: "",
          createdAt: new Date().toISOString(),
          cancelled: true,
        });
        return true;
      }
      if (meta.storagePath) return false;
      meta.cancelled = true;
      return true;
    },
  };
}

function nowIso(raw: unknown) {
  if (typeof raw === "number") return new Date(raw * 1000).toISOString();
  if (typeof raw === "string") return raw;
  return new Date().toISOString();
}
