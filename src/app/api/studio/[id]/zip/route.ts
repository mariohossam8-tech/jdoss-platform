import { PassThrough, Readable } from "stream";
import archiver from "archiver";
import { assertUser, AuthError } from "@/lib/auth";
import { db } from "@/lib/db";
import { storage } from "@/lib/storage";
import { slugify } from "@/lib/slug";
import { AREA_LABEL, fmtTime } from "@/lib/video-studio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Streams a ZIP of extracted photographs. ?ids=a,b,c (default: the picked set), ?version=best|original,
 * ?all=1 for every extracted frame. Files are grouped in folders by area.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await assertUser("ai.run");
  } catch (e) {
    if (e instanceof AuthError) return new Response(e.message, { status: 401 });
    throw e;
  }
  const { id } = await ctx.params;
  const url = new URL(req.url);
  const ids = url.searchParams.get("ids")?.split(",").filter(Boolean);
  const all = url.searchParams.get("all") === "1";
  const version = url.searchParams.get("version") === "original" ? "original" : "best";
  const project = await db.videoProject.findUnique({ where: { id } });
  if (!project) return new Response("Not found", { status: 404 });
  const frames = await db.extractedFrame.findMany({
    where: { projectId: id, ...(ids?.length ? { id: { in: ids } } : all ? {} : { picked: true }) },
    orderBy: { timeSec: "asc" },
  });
  if (!frames.length) return new Response("No frames selected", { status: 400 });

  const zip = archiver("zip", { store: true }); // JPEGs are already compressed
  const out = new PassThrough();
  zip.pipe(out);
  (async () => {
    try {
      const lines = ["file,time,area,shot,caption,width,height,enhancement"];
      for (const [i, f] of frames.entries()) {
        const useEnh = version === "best" && f.enhancedKey;
        const key = useEnh ? f.enhancedKey! : f.key;
        const folder = f.area ? slugify(AREA_LABEL[f.area] ?? f.area) : "frames";
        const name = `${folder}/${String(i + 1).padStart(3, "0")}_${fmtTime(f.timeSec).replace(/[:.]/g, "-")}${useEnh ? "_" + f.enhanceMethod : ""}.jpg`;
        const { stream } = await storage.get(key);
        zip.append(stream, { name });
        lines.push([name, fmtTime(f.timeSec), f.area ?? "", f.shotType ?? "", `"${(f.caption ?? "").replace(/"/g, "'")}"`, useEnh ? f.enhancedWidth : f.width, useEnh ? f.enhancedHeight : f.height, useEnh ? f.enhanceMethod : "original frame"].join(","));
        await new Promise((r) => setImmediate(r));
      }
      zip.append(lines.join("\n") + "\n", { name: "index.csv" });
      await zip.finalize();
    } catch (e) {
      out.destroy(e as Error);
    }
  })();
  const filename = `${slugify(project.title)}-${version === "best" ? "photos" : "original-frames"}.zip`;
  return new Response(Readable.toWeb(out) as ReadableStream, {
    headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store" },
  });
}
