import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { JOB_LABEL } from "@/lib/jobs";
import { PageHead, Badge, timeAgo } from "@/components/admin-ui";
import { JobActions, AutoRefresh } from "./client";

export default async function Jobs() {
  await requireUser("ai.run");
  const [jobs, lastBeat] = await Promise.all([
    db.job.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { createdBy: { select: { name: true } } } }),
    db.job.findFirst({ where: { OR: [{ status: "RUNNING" }, { finishedAt: { not: null } }] }, orderBy: { updatedAt: "desc" }, select: { updatedAt: true } }),
  ]);
  const live = jobs.some((j) => j.status === "QUEUED" || j.status === "RUNNING");
  const queuedLong = jobs.some((j) => j.status === "QUEUED" && Date.now() - j.createdAt.getTime() > 60_000);
  return (
    <>
      <PageHead title="AI & processing" eyebrow="Background jobs">{live && <AutoRefresh />}</PageHead>
      <div className="p-6 md:p-10">
        {queuedLong && <p role="alert" className="mb-4 border border-gold/40 bg-gold/10 px-4 py-3 text-sm">Some jobs have waited over a minute. Check that the worker process is running{lastBeat ? ` (last activity ${timeAgo(lastBeat.updatedAt)})` : ""}.</p>}
        <p className="mb-6 text-sm text-taupe">Long tasks run on the background worker, so you can keep browsing while they process. Failed jobs keep their error and can be retried.</p>
        <div className="overflow-x-auto border border-line bg-ivory">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-[10px] uppercase tracking-[0.16em] text-taupe">
              <tr><th className="px-4 py-3 font-medium">Task</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 font-medium">Progress</th><th className="px-4 py-3 font-medium">Started by</th><th className="px-4 py-3 font-medium">When</th><th className="px-4 py-3"><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {jobs.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-taupe">No jobs yet.</td></tr>}
              {jobs.map((j) => {
                const p = j.payload as { designId?: string };
                return (
                  <tr key={j.id}>
                    <td className="px-4 py-3">{JOB_LABEL[j.type] ?? j.type}{p.designId && <Link href={`/admin/designs/${p.designId}`} className="ml-2 text-xs underline">design</Link>}</td>
                    <td className="px-4 py-3"><Badge s={j.status} /><span className="ml-2 text-xs text-taupe">try {j.attempts}/{j.maxAttempts}</span></td>
                    <td className="max-w-sm px-4 py-3 text-xs">
                      {j.status === "FAILED" ? <span className="text-danger">{j.error}</span> : <>{j.message ?? "—"}{j.status === "RUNNING" && <span className="mt-1 block h-0.5 w-32 bg-sand"><span className="block h-full bg-ink" style={{ width: `${j.progress}%` }} /></span>}</>}
                    </td>
                    <td className="px-4 py-3 text-xs text-taupe">{j.createdBy?.name ?? "System"}</td>
                    <td className="px-4 py-3 text-xs text-taupe">{timeAgo(j.createdAt)}</td>
                    <td className="px-4 py-3 text-right"><JobActions id={j.id} status={j.status} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
