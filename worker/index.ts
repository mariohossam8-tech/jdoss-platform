/**
 * JDOSS background worker. Runs alongside the web app (same database and storage).
 * Claims jobs with FOR UPDATE SKIP LOCKED, so several workers can run safely.
 *   npm run worker
 */
import os from "os";
import type { Job } from "@prisma/client";
import { db } from "../src/lib/db";
import { videoPoster } from "./video-poster";
import { autotag } from "./autotag";
import { videoExtract } from "./video-extract";
import { videoCurate } from "./video-curate";
import { frameEnhance } from "./frame-enhance";

import sharp from "sharp";
import { PermanentError, type Ctx } from "./types";

// The worker shares a small container with the website: keep image memory bounded.
sharp.cache(false);
sharp.concurrency(1);
type Handler = (job: Job, ctx: Ctx) => Promise<unknown>;

const HANDLERS: Record<string, Handler> = { "video.poster": videoPoster, "ai.autotag": autotag,
  "video.extract": videoExtract,
  "video.curate": videoCurate,
  "frame.enhance": frameEnhance,
};
const SINGLE = !process.env.ROLE || process.env.ROLE === "all"; // only worker for this database
const CONCURRENCY = Number(process.env.WORKER_CONCURRENCY || (SINGLE ? 1 : 2));
/** Running jobs report progress at least every few seconds; silence this long means the worker died. */
const STALE_MIN = 4;
let stopping = false;

async function claim(): Promise<Job | null> {
  const rows = await db.$queryRaw<Job[]>`
    UPDATE "Job" SET status = 'RUNNING', "lockedAt" = now(), attempts = attempts + 1, "updatedAt" = now(), message = 'Started'
    WHERE id = (
      SELECT id FROM "Job" WHERE status = 'QUEUED' AND "runAt" <= now()
      ORDER BY "createdAt" ASC FOR UPDATE SKIP LOCKED LIMIT 1
    ) RETURNING *`;
  return rows[0] ?? null;
}

async function run(job: Job) {
  const handler = HANDLERS[job.type];
  const ctx: Ctx = { progress: async (progress, message) => { await db.job.update({ where: { id: job.id }, data: { progress: Math.round(progress), ...(message ? { message } : {}) } }); } };
  try {
    if (!handler) throw new PermanentError(`No handler for job type “${job.type}”.`);
    const result = await handler(job, ctx);
    await db.job.update({ where: { id: job.id }, data: { status: "SUCCEEDED", progress: 100, message: "Completed", result: (result ?? undefined) as object, error: null, finishedAt: new Date(), lockedAt: null } });
    console.log(`✓ ${job.type} ${job.id}`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const retry = !(e instanceof PermanentError) && job.attempts < job.maxAttempts;
    await db.job.update({
      where: { id: job.id },
      data: retry
        ? { status: "QUEUED", error: msg, message: `Retrying after error: ${msg}`, runAt: new Date(Date.now() + 2 ** job.attempts * 15_000), lockedAt: null }
        : { status: "FAILED", error: msg, message: null, finishedAt: new Date(), lockedAt: null },
    });
    console.error(`✗ ${job.type} ${job.id}: ${msg}${retry ? " (will retry)" : ""}`);
  }
}

async function recoverStale(all = false) {
  const stale = await db.job.findMany({
    where: { status: "RUNNING", ...(all ? {} : { updatedAt: { lt: new Date(Date.now() - STALE_MIN * 60_000) } }) },
  });
  for (const j of stale) {
    const out = j.attempts >= j.maxAttempts;
    const msg = "The worker stopped while processing this, most likely because the server ran out of memory.";
    await db.job.update({
      where: { id: j.id },
      data: out
        ? { status: "FAILED", error: `${msg} Try fewer photos or the Fast analysis setting.`, finishedAt: new Date(), lockedAt: null }
        : { status: "QUEUED", lockedAt: null, message: "Restarting after the worker stopped", runAt: new Date() },
    });
    const projectId = (j.payload as { projectId?: string }).projectId;
    if (out && projectId && j.type === "video.extract")
      await db.videoProject.updateMany({ where: { id: projectId }, data: { status: "FAILED", error: `${msg} Try again with fewer photos or the Fast setting.` } });
    if (out && projectId && j.type === "video.curate")
      await db.videoProject.updateMany({ where: { id: projectId }, data: { status: "READY" } });
  }
  if (stale.length) console.log(`Recovered ${stale.length} interrupted job(s)`);
}

async function loop(slot: number) {
  while (!stopping) {
    try {
      const job = await claim();
      if (job) await run(job);
      else await new Promise((r) => setTimeout(r, 1500 + slot * 200));
    } catch (e) {
      console.error("worker loop error", e);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}

async function main() {
  console.log(`JDOSS worker on ${os.hostname()} · concurrency ${CONCURRENCY}`);
  await recoverStale(SINGLE); // a lone worker that just started owns nothing that is still running
  setInterval(() => recoverStale().catch(() => {}), 60_000).unref();
  await Promise.all(Array.from({ length: CONCURRENCY }, (_, i) => loop(i)));
  await db.$disconnect();
}

for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { console.log("Stopping after current jobs…"); stopping = true; });
main();
