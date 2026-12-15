import { randomUUID } from "node:crypto";
import type { VideoCreateInput, VideoJob, VideoProvider } from "./video-provider.ts";

/**
 * In-memory mock provider for tests / Preview dry-run.
 * Never bills. Forbidden when VERCEL_ENV=production.
 */
const jobs = new Map<string, VideoJob>();

export function createMockVideoProvider(): VideoProvider {
  return {
    id: "mock",
    async createJob(input: VideoCreateInput): Promise<VideoJob> {
      if ((process.env.VERCEL_ENV ?? "") === "production") {
        throw new Error("Mock video provider forbidden in Production.");
      }
      const now = new Date().toISOString();
      const job: VideoJob = {
        id: randomUUID(),
        status: "queued",
        format: input.format,
        prompt: input.prompt.slice(0, 2000),
        provider: "mock",
        createdAt: now,
        updatedAt: now,
        liveBilled: false,
        durationSeconds: input.durationSeconds ?? 5,
        mime: "video/mp4",
      };
      jobs.set(job.id, job);
      // Simulate async completion without network
      queueMicrotask(() => {
        const current = jobs.get(job.id);
        if (!current) return;
        current.status = "processing";
        current.updatedAt = new Date().toISOString();
        queueMicrotask(() => {
          const done = jobs.get(job.id);
          if (!done) return;
          done.status = "completed";
          done.updatedAt = new Date().toISOString();
          // Tiny valid-ish placeholder — not a real MP4; UI shows status + download disabled for mock path marker
          done.videoPath = `mock://video/${done.id}.mp4`;
        });
      });
      return { ...job };
    },
    async getJob(id: string) {
      const job = jobs.get(id);
      return job ? { ...job } : null;
    },
  };
}

/** Test helper — clear in-memory jobs between tests. */
export function resetMockVideoJobs() {
  jobs.clear();
}
