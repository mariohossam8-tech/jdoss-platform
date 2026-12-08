import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getSecret } from "@/lib/secrets";
import { pickVariant } from "@/lib/media-url";
import { PageHead, Card, Badge, timeAgo } from "@/components/admin-ui";
import { DesignForm } from "../form";
import { suggestions } from "../suggestions";
import { MediaManager } from "./media-manager";
import { AiPanel } from "./ai-panel";
import { updateDesign, deleteDesign } from "../../../actions";

export default async function EditDesign({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const { created } = await searchParams;
  const d = await db.design.findUnique({ where: { id }, include: { media: { orderBy: { sortOrder: "asc" } }, category: true, createdBy: { select: { name: true } }, collections: { include: { collection: true } } } });
  if (!d) notFound();
  const [categories, job, hasKey, sugg, pendingVideos] = await Promise.all([
    db.category.findMany({ orderBy: [{ library: "desc" }, { sortOrder: "asc" }], select: { id: true, name: true, library: true } }),
    db.job.findFirst({ where: { type: "ai.autotag", payload: { path: ["designId"], equals: id } }, orderBy: { createdAt: "desc" } }),
    getSecret("ANTHROPIC_API_KEY").then(Boolean),
    suggestions(),
    db.job.findMany({ where: { type: "video.poster", status: { in: ["QUEUED", "RUNNING"] } }, select: { payload: true } }),
  ]);
  const processing = new Set(pendingVideos.map((j) => (j.payload as { mediaId: string }).mediaId));
  const canEdit = can(user.role, "design.edit");
  const showProd = can(user.role, "production.view");
  const update = updateDesign.bind(null, d.id);
  const del = deleteDesign.bind(null, d.id);
  return (
    <>
      <PageHead title={d.title} eyebrow={`${d.library === "WEDDING" ? "Wedding" : "Corporate"} · ${d.category.name}`}>
        <Badge s={d.status} />
        <Link href={`/design/${d.slug}`} target="_blank" className="btn-ghost"><ExternalLink className="h-4 w-4" /> View on site</Link>
      </PageHead>
      {created && <p role="status" className="mx-6 mt-6 bg-success/10 px-4 py-3 text-sm text-success md:mx-8">Design created. Add photos and videos below. It stays a draft until you publish it.</p>}
      <div className="grid gap-6 p-6 md:p-8 2xl:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card title={`Photos & videos · ${d.media.length}`}>
            <MediaManager
              designId={d.id}
              coverId={d.coverId}
              canEdit={canEdit}
              items={d.media.map((m) => ({ id: m.id, kind: m.kind, role: m.role, thumb: m.kind === "IMAGE" || m.posterKey ? pickVariant(m, "sm") : null, name: m.originalName, width: m.width, height: m.height, size: Number(m.sizeBytes), palette: m.palette, processing: processing.has(m.id) }))}
            />
          </Card>
          <Card title="Details">
            {showProd ? (
              <DesignForm action={update} categories={categories} suggestions={sugg} canEdit={canEdit}
                values={{ ...d, setting: d.setting ?? "", year: d.year }} />
            ) : <p className="text-sm text-taupe">Your role can view designs on the website.</p>}
          </Card>
        </div>
        <div className="space-y-6">
          {can(user.role, "ai.run") && (
            <Card title="AI design analysis">
              <AiPanel designId={d.id} keyConfigured={hasKey} job={job ? { id: job.id, status: job.status, message: job.message, error: job.error, progress: job.progress, result: job.result as Record<string, unknown> | null } : null} />
            </Card>
          )}
          <Card title="Record">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-taupe">Created</dt><dd>{d.createdAt.toLocaleDateString("en-GB")}{d.createdBy ? ` by ${d.createdBy.name}` : ""}</dd></div>
              <div className="flex justify-between"><dt className="text-taupe">Last edited</dt><dd>{timeAgo(d.updatedAt)}</dd></div>
              <div className="flex justify-between"><dt className="text-taupe">Collections</dt><dd className="text-right">{d.collections.map((c) => c.collection.name).join(", ") || "None"}</dd></div>
            </dl>
          </Card>
          {can(user.role, "design.delete") && (
            <Card title="Danger zone">
              <p className="mb-4 text-sm text-taupe">Deleting removes the design and every file permanently. Archive it instead to hide it but keep it.</p>
              <form action={del}><button className="btn-danger w-full">Delete design permanently</button></form>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
