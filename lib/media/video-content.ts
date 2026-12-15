export type VideoCreationContent = {
  kind: "video";
  jobId?: string;
  format?: string;
  provider?: string;
  durationSeconds?: number | null;
  status?: string;
  videoPath: string | null;
};

export function parseVideoContent(raw: string): VideoCreationContent | null {
  try {
    const parsed = JSON.parse(raw) as Partial<VideoCreationContent>;
    if (parsed?.kind !== "video") return null;
    return {
      kind: "video",
      jobId: typeof parsed.jobId === "string" ? parsed.jobId : undefined,
      format: typeof parsed.format === "string" ? parsed.format : undefined,
      provider: typeof parsed.provider === "string" ? parsed.provider : undefined,
      durationSeconds:
        typeof parsed.durationSeconds === "number" ? parsed.durationSeconds : null,
      status: typeof parsed.status === "string" ? parsed.status : undefined,
      videoPath: typeof parsed.videoPath === "string" ? parsed.videoPath : null,
    };
  } catch {
    return null;
  }
}

export function serializeVideoContent(input: VideoCreationContent) {
  return JSON.stringify({
    kind: "video",
    jobId: input.jobId ?? null,
    format: input.format ?? null,
    provider: input.provider ?? null,
    durationSeconds: input.durationSeconds ?? null,
    status: input.status ?? "completed",
    videoPath: input.videoPath,
  });
}
