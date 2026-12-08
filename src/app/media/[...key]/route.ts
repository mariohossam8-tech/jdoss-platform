import { Readable } from "stream";
import { storage } from "@/lib/storage";

const TYPES: Record<string, string> = {
  webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", avif: "image/avif", gif: "image/gif",
  mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", mkv: "video/x-matroska", zip: "application/zip", pdf: "application/pdf",
};

export async function GET(req: Request, ctx: { params: Promise<{ key: string[] }> }) {
  const { key } = await ctx.params;
  const k = key.map(decodeURIComponent).join("/");
  if (!k.startsWith("media/") && !k.startsWith("seed/")) return new Response("Not found", { status: 404 });
  const st = await storage.stat(k);
  if (!st) return new Response("Not found", { status: 404 });
  const type = TYPES[k.split(".").pop()!.toLowerCase()] ?? "application/octet-stream";
  const headers: Record<string, string> = {
    "Content-Type": type,
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=31536000, immutable",
  };
  const dl = new URL(req.url).searchParams.get("download");
  if (dl) headers["Content-Disposition"] = `attachment; filename="${dl.replace(/[^\w.\- ]+/g, "_").slice(0, 120)}"`;
  const range = req.headers.get("range");
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    let start = m?.[1] ? Number(m[1]) : 0;
    let end = m?.[2] ? Number(m[2]) : st.size - 1;
    if (!m?.[1] && m?.[2]) { start = st.size - Number(m[2]); end = st.size - 1; }
    end = Math.min(end, st.size - 1);
    if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${st.size}` } });
    const { stream } = await storage.get(k, { start, end });
    return new Response(Readable.toWeb(stream) as ReadableStream, {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${st.size}`, "Content-Length": String(end - start + 1) },
    });
  }
  const { stream } = await storage.get(k);
  return new Response(Readable.toWeb(stream) as ReadableStream, { headers: { ...headers, "Content-Length": String(st.size) } });
}
