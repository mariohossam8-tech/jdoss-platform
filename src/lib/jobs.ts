import type { Prisma } from "@prisma/client";
import { db } from "./db";

export const JOB_LABEL: Record<string, string> = {
  "video.poster": "Video poster & metadata",
  "ai.autotag": "AI design analysis",
};

export async function enqueue(type: string, payload: Prisma.InputJsonValue, createdById?: string | null, maxAttempts = 3) {
  return db.job.create({ data: { type, payload, createdById: createdById ?? null, maxAttempts } });
}
