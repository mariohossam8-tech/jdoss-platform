import Anthropic from "@anthropic-ai/sdk";
import type { ExtractedFrame, Job } from "@prisma/client";
import { db } from "../src/lib/db";
import { storage } from "../src/lib/storage";
import { getSecret } from "../src/lib/secrets";
import { AREAS, AREA_KEYS, SHOT_TYPES, parseSettings, type StudioStats } from "../src/lib/video-studio";
import { pickTechnical } from "./video-extract";
import { queueAutoFix } from "./frame-enhance";
import { PermanentError, type Ctx } from "./types";

const MODEL = "claude-opus-5-5";
const BATCH = 8;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["frames"],
  properties: {
    frames: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["index", "area", "shotType", "caption", "tags", "composition", "designVisibility", "peopleDominant", "issues"],
        properties: {
          index: { type: "integer", description: "The frame number given above the image" },
          area: { type: "string", enum: AREA_KEYS, description: "The single event area this frame best documents" },
          shotType: { type: "string", enum: [...SHOT_TYPES] },
          caption: { type: "string", description: "One factual sentence describing what is visible, for a design archive" },
          tags: { type: "array", items: { type: "string" }, description: "3-8 lowercase tags for visible elements, materials and colours" },
          composition: { type: "integer", description: "1-10. Framing, balance, horizon level, subject placement, as a still photograph" },
          designVisibility: { type: "integer", description: "1-10. How clearly and completely the decor/installation can be seen (10 = unobstructed and well lit)" },
          peopleDominant: { type: "boolean", description: "True when people fill most of the frame rather than the design" },
          issues: { type: "string", description: "Short note of visible problems (blur, obstruction, partial view, overlay text, transition), or empty" },
        },
      },
    },
  },
} as const;

type Verdict = {
  index: number; area: string; shotType: string; caption: string; tags: string[];
  composition: number; designVisibility: number; peopleDominant: boolean; issues: string;
};

async function b64(key: string) {
  const { stream } = await storage.get(key);
  const chunks: Buffer[] = [];
  for await (const c of stream) chunks.push(c as Buffer);
  return Buffer.concat(chunks).toString("base64");
}

/** Claude looks at each extracted frame. It labels and scores; it never edits pixels. */
export async function videoCurate(job: Job, ctx: Ctx) {
  const { projectId } = job.payload as { projectId: string };
  const project = await db.videoProject.findUnique({ where: { id: projectId } });
  if (!project) throw new PermanentError("This extraction was deleted.");
  const settings = parseSettings(project.settings);
  const stats = (project.stats ?? {}) as StudioStats;

  const apiKey = await getSecret("ANTHROPIC_API_KEY");
  if (!apiKey) {
    await pickTechnical(projectId, settings.targetCount);
    const autoFixed = await queueAutoFix(projectId, settings, job.createdById);
    await db.videoProject.update({ where: { id: projectId }, data: { status: "READY", stats: { ...stats, autoFixed, aiSkipped: "No Anthropic API key is configured, so frames were ranked on image quality only." } } });
    return { skipped: true };
  }

  try {
    await db.videoProject.update({ where: { id: projectId }, data: { status: "CURATING", jobId: job.id } });
    const frames = await db.extractedFrame.findMany({ where: { projectId }, orderBy: { timeSec: "asc" } });
    const todo = frames.filter((f) => f.aiScore === null);
    const client = new Anthropic({ apiKey });
    const lib = project.library === "WEDDING" ? "wedding" : "corporate event";
    const areaList = AREAS.map((a) => `${a.key} = ${a.label}`).join("; ");
    let done = frames.length - todo.length, model = MODEL;

    for (let i = 0; i < todo.length; i += BATCH) {
      const batch = todo.slice(i, i + BATCH);
      const content: Anthropic.Beta.BetaContentBlockParam[] = [];
      for (const [j, f] of batch.entries()) {
        content.push({ type: "text", text: `Frame ${j}` });
        content.push({ type: "image", source: { type: "base64", media_type: "image/webp", data: await b64((f.variants as Record<string, string>).md ?? (f.variants as Record<string, string>).sm) } });
      }
      content.push({
        type: "text",
        text: `These are still frames extracted from a ${lib} video filmed by JDOSS Events, a luxury event design and production studio.
The studio wants real photographs of its own work: stages, backdrops, entrances, tables, florals, ceilings, lighting and the details of each installation.
For every frame, report which area it documents (${areaList}), the shot type, a factual caption, tags, and two scores.
Judge each frame as a still photograph. Describe only what is visible; do not guess venue or people's names. Return one entry per frame, using the frame number as index.`,
      });

      const res = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 6000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
        messages: [{ role: "user", content }],
      } as Anthropic.Beta.MessageCreateParamsNonStreaming);
      model = res.model;
      if (res.stop_reason === "refusal") throw new PermanentError("Claude declined to review these frames.");
      const text = res.content.find((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")?.text;
      if (!text) throw new Error("Claude returned no review for a batch of frames.");
      const verdicts = (JSON.parse(text) as { frames: Verdict[] }).frames;

      for (const v of verdicts) {
        const f = batch[v.index];
        if (!f) continue;
        const comp = clamp(v.composition), vis = clamp(v.designVisibility);
        const ai = (0.45 * comp + 0.55 * vis) / 10 - (settings.preferDecor && v.peopleDominant ? 0.35 : 0);
        await db.extractedFrame.update({
          where: { id: f.id },
          data: {
            area: AREA_KEYS.includes(v.area as never) ? v.area : null,
            shotType: (SHOT_TYPES as readonly string[]).includes(v.shotType) ? v.shotType : null,
            caption: v.caption?.slice(0, 400) || null,
            tags: (v.tags ?? []).map((t) => t.toLowerCase().trim()).filter(Boolean).slice(0, 8),
            aiNote: v.issues?.slice(0, 300) || null,
            aiScore: Math.round(ai * 1000) / 1000,
            score: Math.round((0.4 * f.techScore + 0.6 * ai) * 1000) / 1000,
          },
        });
      }
      done += batch.length;
      await ctx.progress(5 + (done / frames.length) * 85, `Claude reviewed ${done} of ${frames.length} frames`);
    }

    await ctx.progress(93, "Choosing the final set");
    const fresh = await db.extractedFrame.findMany({ where: { projectId } });
    const picked = choose(fresh, settings.targetCount, settings.focus, settings.preferDecor);
    await db.extractedFrame.updateMany({ where: { projectId }, data: { picked: false } });
    await db.extractedFrame.updateMany({ where: { id: { in: picked } }, data: { picked: true } });
    const autoFixed = await queueAutoFix(projectId, settings, job.createdById);
    await db.videoProject.update({ where: { id: projectId }, data: { status: "READY", stats: { ...stats, aiModel: model, aiFrames: frames.length, aiSkipped: undefined, autoFixed } } });
    return { reviewed: frames.length, picked: picked.length, model };
  } catch (e) {
    if (e instanceof PermanentError || job.attempts >= job.maxAttempts) {
      // The extracted frames are still good: fall back to the technical ranking rather than losing the work.
      await pickTechnical(projectId, settings.targetCount);
      const autoFixed = await queueAutoFix(projectId, settings, job.createdById);
      await db.videoProject.update({
        where: { id: projectId },
        data: { status: "READY", stats: { ...stats, autoFixed, aiSkipped: `AI review stopped: ${e instanceof Error ? e.message : String(e)} Frames are ranked on image quality; you can retry the review.` } },
      });
    }
    throw e;
  }
}

const clamp = (n: number) => Math.max(1, Math.min(10, Number(n) || 1));

/**
 * Picks the final set: best-scoring first, but spread across areas so one installation does not take every slot,
 * while still allowing several angles (wide + close-up) of the same area.
 */
export function choose(frames: ExtractedFrame[], target: number, focus: string[], preferDecor: boolean) {
  const pool = frames
    .filter((f) => !f.rejected)
    .filter((f) => !(preferDecor && f.area === "people" && (f.aiScore ?? 1) < 0.5))
    .map((f) => ({ f, s: f.score + (focus.length && f.area && focus.includes(f.area) ? 0.15 : 0) }))
    .sort((a, b) => b.s - a.s);
  const areas = new Set(pool.map((p) => p.f.area ?? "other"));
  const cap = Math.max(2, Math.ceil((target / Math.max(1, areas.size)) * (focus.length ? 1.6 : 1.3)));
  const per = new Map<string, number>(), shotsPer = new Map<string, Set<string>>();
  const out: string[] = [];
  // First pass: respect the per-area cap and prefer a new shot type within an area.
  for (const { f } of pool) {
    if (out.length >= target) break;
    const a = f.area ?? "other";
    const n = per.get(a) ?? 0;
    const types = shotsPer.get(a) ?? new Set();
    if (n >= cap) continue;
    if (n >= 2 && f.shotType && types.has(f.shotType) && types.size < 3) continue;
    out.push(f.id); per.set(a, n + 1); types.add(f.shotType ?? ""); shotsPer.set(a, types);
  }
  for (const { f } of pool) {
    if (out.length >= target) break;
    if (!out.includes(f.id)) out.push(f.id);
  }
  return out;
}
