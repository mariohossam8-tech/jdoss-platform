"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { assertUser, AuthError } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { enqueue } from "@/lib/jobs";
import { storage } from "@/lib/storage";
import { saveImage } from "@/lib/media";
import { uniqueSlug } from "@/lib/slug";
import { colorFamily } from "@/lib/catalog";
import { getSecret } from "@/lib/secrets";
import { AREA_LABEL, ENHANCE_METHODS, categoryForArea, parseSettings, type EnhanceMethod } from "@/lib/video-studio";

export type StudioResult = { ok?: boolean; error?: string; message?: string; designs?: { id: string; title: string }[] };

async function guard(fn: () => Promise<StudioResult>): Promise<StudioResult> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AuthError) return { error: e.message };
    if ((e as { digest?: string }).digest?.startsWith("NEXT_REDIRECT")) throw e;
    console.error(e);
    return { error: "Something went wrong. Please try again." };
  }
}

const page = (id: string) => revalidatePath(`/admin/studio/${id}`);

function frameKeys(f: { key: string; variants: unknown; enhancedKey: string | null; enhancedVariants: unknown }) {
  return [f.key, ...Object.values((f.variants as Record<string, string>) ?? {}), ...(f.enhancedKey ? [f.enhancedKey] : []), ...Object.values((f.enhancedVariants as Record<string, string>) ?? {})];
}

/** Runs the extraction again with new settings. Earlier frames are replaced. */
export async function rerunExtraction(id: string, raw: unknown): Promise<StudioResult> {
  return guard(async () => {
    const user = await assertUser("ai.run");
    const p = await db.videoProject.findUniqueOrThrow({ where: { id } });
    const busy = p.jobId && (await db.job.findFirst({ where: { id: p.jobId, status: { in: ["QUEUED", "RUNNING"] } } }));
    if (busy) return { error: "This video is still processing. Wait for it to finish, or cancel it under AI & processing." };
    const settings = parseSettings(raw);
    const job = await enqueue("video.extract", { projectId: id }, user.id, 2);
    await db.videoProject.update({ where: { id }, data: { settings, status: "QUEUED", error: null, jobId: job.id, stats: undefined } });
    await logActivity(user.id, "studio", "video", id, `re-ran extraction on “${p.title}”`);
    page(id);
    return { ok: true, message: "Extraction queued with the new settings." };
  });
}

export async function retryCuration(id: string): Promise<StudioResult> {
  return guard(async () => {
    const user = await assertUser("ai.run");
    if (!(await getSecret("ANTHROPIC_API_KEY"))) return { error: "Add an Anthropic API key under Integrations first." };
    const job = await enqueue("video.curate", { projectId: id }, user.id, 2);
    await db.videoProject.update({ where: { id }, data: { status: "CURATING", jobId: job.id } });
    page(id);
    return { ok: true, message: "AI review queued." };
  });
}

export async function renameProject(id: string, title: string): Promise<StudioResult> {
  return guard(async () => {
    await assertUser("ai.run");
    const t = title.trim().slice(0, 120);
    if (!t) return { error: "Give the extraction a name." };
    await db.videoProject.update({ where: { id }, data: { title: t } });
    page(id);
    return { ok: true };
  });
}

export async function deleteProject(id: string): Promise<StudioResult> {
  const r = await guard(async () => {
    const user = await assertUser("ai.run");
    const p = await db.videoProject.findUniqueOrThrow({ where: { id }, include: { frames: true } });
    if (p.jobId) await db.job.updateMany({ where: { id: p.jobId, status: "QUEUED" }, data: { status: "CANCELLED", finishedAt: new Date() } });
    const keys = [p.videoKey, p.posterKey, ...p.frames.flatMap(frameKeys)].filter(Boolean) as string[];
    await db.videoProject.delete({ where: { id } });
    for (const k of keys) await storage.remove(k).catch(() => {});
    await logActivity(user.id, "delete", "video", id, `deleted the video extraction “${p.title}”`);
    return { ok: true };
  });
  if (r.error) return r;
  revalidatePath("/admin/studio");
  redirect("/admin/studio");
}

export async function setFrames(projectId: string, ids: string[], patch: { picked?: boolean; starred?: boolean; rejected?: boolean }): Promise<StudioResult> {
  return guard(async () => {
    await assertUser("ai.run");
    const data: Record<string, boolean> = {};
    for (const k of ["picked", "starred", "rejected"] as const) if (typeof patch[k] === "boolean") data[k] = patch[k]!;
    if (data.rejected) data.picked = false;
    await db.extractedFrame.updateMany({ where: { projectId, id: { in: ids } }, data });
    page(projectId);
    return { ok: true };
  });
}

export async function enhanceFrames(projectId: string, ids: string[], method: EnhanceMethod): Promise<StudioResult> {
  return guard(async () => {
    const user = await assertUser("ai.run");
    const m = ENHANCE_METHODS[method];
    if (!m) return { error: "Unknown enhancement." };
    if (m.needs && !(await getSecret(m.needs))) return { error: "AI upscaling needs a Replicate API token. Add one under Integrations, or use the classic upscale." };
    const frames = await db.extractedFrame.findMany({ where: { projectId, id: { in: ids } }, select: { id: true } });
    for (const f of frames) {
      const job = await enqueue("frame.enhance", { projectId, frameId: f.id, method }, user.id, 2);
      await db.extractedFrame.update({ where: { id: f.id }, data: { enhanceJobId: job.id } });
    }
    page(projectId);
    return { ok: true, message: `${frames.length} frame${frames.length === 1 ? "" : "s"} queued for “${m.label}”.` };
  });
}

export async function removeEnhancement(projectId: string, frameId: string): Promise<StudioResult> {
  return guard(async () => {
    await assertUser("ai.run");
    const f = await db.extractedFrame.findFirstOrThrow({ where: { id: frameId, projectId } });
    for (const k of [f.enhancedKey, ...Object.values((f.enhancedVariants as Record<string, string>) ?? {})]) if (k) await storage.remove(k).catch(() => {});
    await db.extractedFrame.update({ where: { id: frameId }, data: { enhancedKey: null, enhancedVariants: undefined, enhancedWidth: null, enhancedHeight: null, enhanceMethod: null } });
    page(projectId);
    return { ok: true };
  });
}

async function readAll(key: string) {
  const { stream } = await storage.get(key);
  const chunks: Buffer[] = [];
  for await (const c of stream) chunks.push(c as Buffer);
  return Buffer.concat(chunks);
}

/**
 * Copies chosen frames into the design library as real photos.
 * mode "new": one new draft design; "existing": add to a design; "byArea": one draft design per detected area.
 */
export async function saveToLibrary(
  projectId: string,
  ids: string[],
  o: { mode: "new" | "existing" | "byArea"; categoryId?: string; designId?: string; title?: string; useEnhanced?: boolean },
): Promise<StudioResult> {
  return guard(async () => {
    const user = await assertUser("design.edit");
    const p = await db.videoProject.findUniqueOrThrow({ where: { id: projectId } });
    const frames = await db.extractedFrame.findMany({ where: { projectId, id: { in: ids } }, orderBy: { timeSec: "asc" } });
    if (!frames.length) return { error: "Select at least one frame." };
    const cats = await db.category.findMany({ where: { library: p.library }, orderBy: { sortOrder: "asc" } });

    const groups: { title: string; categoryId?: string; designId?: string; frames: typeof frames }[] = [];
    if (o.mode === "existing") {
      if (!o.designId) return { error: "Choose the design to add these photos to." };
      groups.push({ title: "", designId: o.designId, frames });
    } else if (o.mode === "new") {
      if (!o.categoryId || !cats.some((c) => c.id === o.categoryId)) return { error: "Choose a category for the new design." };
      groups.push({ title: o.title?.trim() || p.title, categoryId: o.categoryId, frames });
    } else {
      const by = new Map<string, typeof frames>();
      for (const f of frames) by.set(f.area ?? "other", [...(by.get(f.area ?? "other") ?? []), f]);
      for (const [area, fs] of by) {
        const name = categoryForArea(area, p.library);
        const cat = cats.find((c) => c.name === name) ?? cats.find((c) => c.id === o.categoryId) ?? cats[cats.length - 1];
        groups.push({ title: `${p.title}: ${AREA_LABEL[area] ?? "Selected frames"}`, categoryId: cat.id, frames: fs });
      }
    }

    const created: { id: string; title: string }[] = [];
    for (const g of groups) {
      let designId = g.designId;
      if (!designId) {
        const tags = [...new Set(g.frames.flatMap((f) => f.tags))].slice(0, 12);
        const palette = g.frames[0].palette;
        const d = await db.design.create({
          data: {
            library: p.library, categoryId: g.categoryId!, title: g.title.slice(0, 140), slug: uniqueSlug(g.title), status: "DRAFT",
            description: g.frames.find((f) => f.caption)?.caption ?? null, tags, palette, colorFamilies: [...new Set(palette.slice(0, 3).map(colorFamily))],
            eventName: p.title, notes: `Photographs extracted from the video “${p.originalName ?? p.title}” in the Video-to-Photo studio.`, createdById: user.id,
          },
        });
        designId = d.id;
        created.push({ id: d.id, title: d.title });
      } else {
        const d = await db.design.findUniqueOrThrow({ where: { id: designId } });
        created.push({ id: d.id, title: d.title });
      }
      for (const f of g.frames) {
        const useEnh = o.useEnhanced !== false && f.enhancedKey;
        const buf = await readAll(useEnh ? f.enhancedKey! : f.key);
        const m = await saveImage(buf, { designId, originalName: `frame-${f.timeSec.toFixed(2)}s.jpg`, mime: "image/jpeg", userId: user.id });
        if (f.caption) await db.media.update({ where: { id: m.id }, data: { caption: f.caption, alt: f.caption } });
        const d = await db.design.findUniqueOrThrow({ where: { id: designId }, select: { coverId: true } });
        if (!d.coverId) await db.design.update({ where: { id: designId }, data: { coverId: m.id } });
        await db.extractedFrame.update({ where: { id: f.id }, data: { savedDesignId: designId } });
      }
      await logActivity(user.id, "upload", "design", designId, `added ${g.frames.length} photo${g.frames.length === 1 ? "" : "s"} from a video to “${created[created.length - 1].title}”`);
    }
    revalidatePath("/", "layout");
    return { ok: true, designs: created, message: `Saved ${frames.length} photo${frames.length === 1 ? "" : "s"} to ${created.length} design${created.length === 1 ? "" : "s"}.` };
  });
}
