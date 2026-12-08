import { execFile } from "child_process";
import { promisify } from "util";
import type { Job } from "@prisma/client";
import { db } from "../src/lib/db";
import { storage } from "../src/lib/storage";
import { processImage } from "../src/lib/image";
import { colorFamily } from "../src/lib/catalog";
import { localCopy } from "./files";
import { PermanentError, type Ctx } from "./types";

const run = promisify(execFile);

/** Reads real video metadata with ffprobe and extracts a poster frame with ffmpeg (no AI, no alteration). */
export async function videoPoster(job: Job, ctx: Ctx) {
  const { mediaId } = job.payload as { mediaId: string };
  const m = await db.media.findUnique({ where: { id: mediaId } });
  if (!m) throw new PermanentError("The video was deleted before it could be processed.");
  await ctx.progress(10, "Reading video metadata");
  const { file, cleanup } = await localCopy(m.key);
  try {
    const probe = await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", file]);
    const info = JSON.parse(probe.stdout) as { streams?: { width: number; height: number }[]; format?: { duration?: string } };
    const v = info.streams?.[0];
    if (!v) throw new PermanentError("This file has no readable video stream.");
    const duration = Number(info.format?.duration ?? 0);
    await ctx.progress(40, "Extracting poster frame");
    const at = Math.max(0, Math.min(duration * 0.15, duration - 0.5));
    const { stdout } = await run("ffmpeg", ["-v", "error", "-ss", at.toFixed(2), "-i", file, "-frames:v", "1", "-q:v", "2", "-f", "image2pipe", "-vcodec", "mjpeg", "pipe:1"], { encoding: "buffer", maxBuffer: 64 * 1024 * 1024 });
    const frame = stdout as unknown as Buffer;
    if (!frame.length) throw new Error("ffmpeg returned no frame.");
    await ctx.progress(70, "Saving preview images");
    const p = await processImage(frame);
    const base = m.key.replace(/\/[^/]+$/, "");
    const variants: Record<string, string> = {};
    for (const [name, b] of Object.entries(p.variants)) {
      const k = `${base}/poster-${name}.webp`;
      await storage.put(k, b, "image/webp", b.length);
      variants[name] = k;
    }
    await db.media.update({
      where: { id: m.id },
      data: { width: v.width, height: v.height, durationSec: duration, posterKey: variants.md ?? variants.sm, variants, palette: p.palette, dominant: p.dominant, blurData: p.blurData },
    });
    // A design made only of videos still gets a cover image.
    if (m.designId) {
      const d = await db.design.findUnique({ where: { id: m.designId } });
      if (d && !d.coverId) await db.design.update({ where: { id: d.id }, data: { coverId: m.id, palette: d.palette.length ? undefined : p.palette, colorFamilies: d.palette.length ? undefined : [...new Set(p.palette.slice(0, 3).map(colorFamily))] } });
    }
    return { width: v.width, height: v.height, duration };
  } finally {
    await cleanup();
  }
}
