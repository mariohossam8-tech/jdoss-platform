import fs from "fs";
import path from "path";
import { randomBytes } from "crypto";
import type { MediaRole } from "@prisma/client";
import { db } from "./db";
import { storage } from "./storage";
import { processImage } from "./image";
import { enqueue } from "./jobs";

const ym = () => {
  const d = new Date();
  return `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/heic", "image/heif", "image/tiff"];
export const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm", "video/x-matroska", "video/x-msvideo"];

function ext(name: string, mime: string) {
  const e = path.extname(name).toLowerCase().replace(/[^.a-z0-9]/g, "");
  if (e) return e;
  return "." + (mime.split("/")[1] || "bin");
}

type Opts = { designId?: string | null; originalName: string; mime: string; userId?: string | null; role?: MediaRole; sortOrder?: number };

export async function saveImage(buf: Buffer, o: Opts) {
  const base = `media/${ym()}/${randomBytes(8).toString("hex")}`;
  const p = await processImage(buf);
  const originalKey = `${base}/original${ext(o.originalName, o.mime)}`;
  await storage.put(originalKey, buf, o.mime, buf.length);
  const variants: Record<string, string> = {};
  for (const [name, b] of Object.entries(p.variants)) {
    const k = `${base}/${name}.webp`;
    await storage.put(k, b, "image/webp", b.length);
    variants[name] = k;
  }
  const sortOrder = o.sortOrder ?? (o.designId ? await db.media.count({ where: { designId: o.designId } }) : 0);
  return db.media.create({
    data: {
      designId: o.designId ?? null,
      kind: "IMAGE",
      role: o.role ?? "GALLERY",
      key: originalKey,
      originalName: o.originalName,
      mime: o.mime,
      sizeBytes: BigInt(buf.length),
      width: p.width,
      height: p.height,
      palette: p.palette,
      dominant: p.dominant,
      blurData: p.blurData,
      variants,
      sortOrder,
      uploadedById: o.userId ?? null,
    },
  });
}

/** Moves an already-written temp file into storage. Poster frame + metadata happen in the background worker. */
export async function saveVideoFile(tmpPath: string, size: number, o: Opts) {
  const base = `media/${ym()}/${randomBytes(8).toString("hex")}`;
  const key = `${base}/original${ext(o.originalName, o.mime)}`;
  await storage.put(key, fs.createReadStream(tmpPath), o.mime, size);
  const sortOrder = o.sortOrder ?? (o.designId ? await db.media.count({ where: { designId: o.designId } }) : 0);
  const m = await db.media.create({
    data: {
      designId: o.designId ?? null,
      kind: "VIDEO",
      role: o.role ?? "GALLERY",
      key,
      originalName: o.originalName,
      mime: o.mime,
      sizeBytes: BigInt(size),
      sortOrder,
      uploadedById: o.userId ?? null,
    },
  });
  await enqueue("video.poster", { mediaId: m.id }, o.userId);
  return m;
}

export function mediaKeys(m: { key: string; variants: unknown; posterKey: string | null }) {
  const keys = [m.key, ...Object.values((m.variants ?? {}) as Record<string, string>)];
  if (m.posterKey) keys.push(m.posterKey);
  return keys;
}

export async function deleteMediaFiles(m: { key: string; variants: unknown; posterKey: string | null }) {
  await Promise.all(mediaKeys(m).map((k) => storage.remove(k).catch(() => {})));
}
