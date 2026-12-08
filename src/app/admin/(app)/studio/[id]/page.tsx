import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getSecret } from "@/lib/secrets";
import { mediaUrl } from "@/lib/media-url";
import { parseSettings, type StudioStats } from "@/lib/video-studio";
import { Review, type FrameView } from "./review";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const p = await db.videoProject.findUnique({ where: { id: (await params).id }, select: { title: true } });
  return { title: p ? `${p.title} · Video to photo` : "Video to photo" };
}

export default async function StudioProject({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser("ai.run");
  const { id } = await params;
  const p = await db.videoProject.findUnique({ where: { id }, include: { frames: { orderBy: { timeSec: "asc" } } } });
  if (!p) notFound();
  const [cats, designs, anthropic, replicate, savedDesigns] = await Promise.all([
    db.category.findMany({ where: { library: p.library }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    db.design.findMany({ where: { library: p.library, status: { not: "ARCHIVED" } }, orderBy: [{ category: { sortOrder: "asc" } }, { title: "asc" }], select: { id: true, title: true, category: { select: { name: true } } } }),
    getSecret("ANTHROPIC_API_KEY"),
    getSecret("REPLICATE_API_TOKEN"),
    db.design.findMany({ where: { id: { in: [...new Set(p.frames.map((f) => f.savedDesignId).filter(Boolean) as string[])] } }, select: { id: true, title: true } }),
  ]);
  const frames: FrameView[] = p.frames.map((f) => {
    const v = (f.variants ?? {}) as Record<string, string>;
    const ev = (f.enhancedVariants ?? {}) as Record<string, string>;
    return {
      id: f.id, t: f.timeSec, shot: f.shotIndex, sm: mediaUrl(v.sm), md: mediaUrl(v.md ?? v.sm), lg: mediaUrl(v.lg ?? v.md), full: mediaUrl(f.key),
      enhSm: f.enhancedKey ? mediaUrl(ev.sm) : null, enhMd: f.enhancedKey ? mediaUrl(ev.md ?? ev.sm) : null, enhLg: f.enhancedKey ? mediaUrl(ev.lg ?? ev.md) : null, enhFull: f.enhancedKey ? mediaUrl(f.enhancedKey) : null,
      w: f.width, h: f.height, ew: f.enhancedWidth, eh: f.enhancedHeight, method: f.enhanceMethod, blur: f.blurData,
      sharpness: f.sharpness, exposure: f.exposure, tech: f.techScore, ai: f.aiScore, score: f.score,
      area: f.area, shotType: f.shotType, caption: f.caption, tags: f.tags, note: f.aiNote, palette: f.palette,
      picked: f.picked, starred: f.starred, rejected: f.rejected, saved: f.savedDesignId,
    };
  });
  return (
    <>
      <div className="border-b border-line bg-ivory px-6 pt-6 md:px-10"><Link href="/admin/studio" className="text-xs text-taupe hover:text-ink">← All extractions</Link></div>
      <Review
        project={{
          id: p.id, title: p.title, status: p.status, error: p.error, library: p.library, video: mediaUrl(p.videoKey), originalName: p.originalName,
          size: Number(p.sizeBytes), width: p.width, height: p.height, fps: p.fps, duration: p.durationSec, stats: (p.stats ?? {}) as StudioStats, settings: parseSettings(p.settings),
        }}
        frames={frames}
        categories={cats}
        designs={designs.map((d) => ({ id: d.id, title: d.title, category: d.category.name }))}
        saved={savedDesigns}
        hasClaude={!!anthropic}
        hasReplicate={!!replicate}
        canSave={can(user.role, "design.edit")}
      />
    </>
  );
}
