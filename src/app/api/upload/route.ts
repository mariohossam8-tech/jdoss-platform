import fs from "fs";
import fsp from "fs/promises";
import os from "os";
import path from "path";
import { randomBytes } from "crypto";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import type { ReadableStream as WebReadableStream } from "stream/web";
import { assertUser, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";
import { IMAGE_TYPES, VIDEO_TYPES, saveImage, saveVideoFile } from "@/lib/media";
import { logActivity } from "@/lib/activity";
import type { MediaRole } from "@prisma/client";

export const runtime = "nodejs";
export const maxDuration = 300;

const MAX_IMAGE = 60 * 1024 * 1024; // 60 MB
const MAX_VIDEO = 8 * 1024 * 1024 * 1024; // 8 GB

/**
 * Raw streaming upload, one file per request, so the browser can report true progress
 * and multi-GB videos never sit in memory. Headers: x-filename, x-design-id, x-media-role.
 */
export async function POST(req: Request) {
  let tmp = "";
  try {
    const user = await assertUser("design.edit");
    const mime = (req.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    const name = decodeURIComponent(req.headers.get("x-filename") || "upload");
    const designId = req.headers.get("x-design-id") || null;
    const role = (req.headers.get("x-media-role") || "GALLERY") as MediaRole;
    if (!["GALLERY", "REFERENCE", "BEFORE", "AFTER"].includes(role)) return Response.json({ error: "Unknown media role." }, { status: 400 });
    const isImage = IMAGE_TYPES.includes(mime);
    const isVideo = VIDEO_TYPES.includes(mime);
    if (!isImage && !isVideo) return Response.json({ error: `“${name}” is not a supported image or video type.` }, { status: 415 });
    if (designId && !(await db.design.findUnique({ where: { id: designId }, select: { id: true } })))
      return Response.json({ error: "That design no longer exists." }, { status: 404 });
    if (!req.body) return Response.json({ error: "Empty upload." }, { status: 400 });

    tmp = path.join(os.tmpdir(), `jdoss-up-${randomBytes(8).toString("hex")}`);
    let size = 0;
    const limit = isImage ? MAX_IMAGE : MAX_VIDEO;
    const src = Readable.fromWeb(req.body as unknown as WebReadableStream);
    src.on("data", (c: Buffer) => {
      size += c.length;
      if (size > limit) src.destroy(new Error("too-large"));
    });
    await pipeline(src, fs.createWriteStream(tmp));

    const media = isImage
      ? await saveImage(await fsp.readFile(tmp), { designId, originalName: name, mime, userId: user.id, role })
      : await saveVideoFile(tmp, size, { designId, originalName: name, mime, userId: user.id, role });

    if (designId) {
      const d = await db.design.findUnique({ where: { id: designId }, select: { coverId: true, title: true, palette: true } });
      if (d && !d.coverId && media.kind === "IMAGE")
        await db.design.update({ where: { id: designId }, data: { coverId: media.id, palette: d.palette.length ? undefined : media.palette } });
      else await db.design.update({ where: { id: designId }, data: { updatedAt: new Date() } });
      await logActivity(user.id, "upload", "design", designId, `uploaded ${media.kind === "VIDEO" ? "a video" : "a photo"} to “${d?.title}”`);
    }
    return Response.json({ media: { ...media, sizeBytes: Number(media.sizeBytes) } });
  } catch (e) {
    if (e instanceof AuthError) return Response.json({ error: e.message }, { status: 401 });
    if (e instanceof Error && e.message === "too-large") return Response.json({ error: "File is larger than the upload limit." }, { status: 413 });
    console.error(e);
    return Response.json({ error: "Upload failed. Please retry." }, { status: 500 });
  } finally {
    if (tmp) fsp.rm(tmp, { force: true }).catch(() => {});
  }
}
