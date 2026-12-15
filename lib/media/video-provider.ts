/**
 * Video generation provider abstraction.
 * Paid calls require VIDEO_LIVE_ENABLED=1 + provider API key (never auto).
 */

export type VideoFormatId = "9:16" | "1:1" | "16:9";

export type VideoJobStatus =
  | "queued"
  | "processing"
  | "completed"
  | "failed"
  | "cancelled";

export type VideoCreateInput = {
  prompt: string;
  format: VideoFormatId;
  sector?: string;
  commerceType?: string;
  objective?: string;
  tone?: string;
  style?: string;
  product?: string;
  durationSeconds?: number;
};

export type VideoJob = {
  id: string;
  status: VideoJobStatus;
  format: VideoFormatId;
  prompt: string;
  provider: string;
  createdAt: string;
  updatedAt: string;
  error?: string;
  /** Private storage path or data URL (mock only). */
  videoPath?: string | null;
  mime?: string;
  durationSeconds?: number;
  /** True when this job used a paid provider call. */
  liveBilled: boolean;
};

export type VideoProvider = {
  id: string;
  createJob(input: VideoCreateInput): Promise<VideoJob>;
  getJob(id: string): Promise<VideoJob | null>;
  /** Soft cancel when supported (mock / local meta). No paid remote cancel required. */
  cancelJob?(id: string): Promise<boolean>;
};

export function parseVideoFormat(raw: string | null | undefined): VideoFormatId | null {
  const v = (raw ?? "").trim();
  if (v === "9:16" || v === "Vertical 9:16") return "9:16";
  if (v === "1:1" || v === "Carré 1:1") return "1:1";
  if (v === "16:9" || v === "Horizontal 16:9") return "16:9";
  return null;
}

/** Live paid generation is opt-in only. */
export function isVideoLiveEnabled() {
  return process.env.VIDEO_LIVE_ENABLED?.trim() === "1";
}

export function getConfiguredVideoProviderId(): "openai" | "mock" | null {
  const raw = (process.env.VIDEO_PROVIDER ?? "").trim().toLowerCase();
  if (raw === "openai" || raw === "mock") return raw;
  return null;
}

/**
 * Ready for UI/API when:
 * - mock provider in non-production (tests / Preview without spend), or
 * - openai configured with key (jobs still refuse live until VIDEO_LIVE_ENABLED=1).
 */
export function isVideoProviderReady() {
  const id = getConfiguredVideoProviderId();
  if (!id) return false;
  if (id === "mock") {
    const env = process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "";
    return env !== "production";
  }
  if (id === "openai") {
    return Boolean(process.env.OPENAI_API_KEY?.trim() || process.env.VIDEO_OPENAI_API_KEY?.trim());
  }
  return false;
}
