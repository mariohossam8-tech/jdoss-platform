import type { Prisma } from "@prisma/client";
import { db } from "./db";

export const JOB_LABEL: Record<string, string> = {
  "video.poster": "Video poster & metadata",
  "ai.autotag": "AI design analysis",
  "video.extract": "Video to photo: frame extraction",
  "video.curate": "Video to photo: AI frame review",
  "frame.enhance": "Frame enhancement",
};

export async function enqueue(type: string, payload: Prisma.InputJsonValue, createdById?: string | null, maxAttempts = 3) {
  return db.job.create({ data: { type, payload, createdById: createdById ?? null, maxAttempts } });
}
