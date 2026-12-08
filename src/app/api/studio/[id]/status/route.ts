import { assertUser, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Real processing state, read straight from the job table. Polled by the studio page. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await assertUser("ai.run");
    const { id } = await ctx.params;
    const p = await db.videoProject.findUnique({ where: { id }, select: { status: true, error: true, jobId: true, updatedAt: true, _count: { select: { frames: true } } } });
    if (!p) return Response.json({ error: "Not found" }, { status: 404 });
    const job = p.jobId ? await db.job.findUnique({ where: { id: p.jobId }, select: { status: true, progress: true, message: true, error: true, attempts: true, maxAttempts: true, runAt: true } }) : null;
    const enhancing = await db.job.findMany({
      where: { type: "frame.enhance", status: { in: ["QUEUED", "RUNNING"] }, payload: { path: ["projectId"], equals: id } },
      select: { id: true, status: true, progress: true, message: true, payload: true },
    });
    const failed = await db.job.findMany({
      where: { type: "frame.enhance", status: "FAILED", finishedAt: { gt: new Date(Date.now() - 10 * 60_000) }, payload: { path: ["projectId"], equals: id } },
      select: { error: true, payload: true }, orderBy: { finishedAt: "desc" }, take: 5,
    });
    return Response.json({
      failedEnhance: failed.map((j) => ({ frameId: (j.payload as { frameId: string }).frameId, error: j.error })),
      status: p.status, error: p.error, frames: p._count.frames, updatedAt: p.updatedAt,
      job,
      enhancing: enhancing.map((j) => ({ frameId: (j.payload as { frameId: string }).frameId, status: j.status, progress: j.progress, message: j.message })),
    });
  } catch (e) {
    if (e instanceof AuthError) return Response.json({ error: e.message }, { status: 401 });
    throw e;
  }
}
