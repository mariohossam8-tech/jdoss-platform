import sharp from "sharp";
import type { Job } from "@prisma/client";
import { db } from "../src/lib/db";
import { storage } from "../src/lib/storage";
import { processImage } from "../src/lib/image";
import { getSecret } from "../src/lib/secrets";
import { ENHANCE_METHODS, type EnhanceMethod } from "../src/lib/video-studio";
import { PermanentError, type Ctx } from "./types";

async function read(key: string) {
  const { stream } = await storage.get(key);
  const chunks: Buffer[] = [];
  for await (const c of stream) chunks.push(c as Buffer);
  return Buffer.concat(chunks);
}

const MAX_PIXELS = 8192 * 8192;

/** Classic resampling. Mathematically cannot invent content. */
async function lanczos(src: Buffer, w: number) {
  return sharp(src).resize({ width: w * 2, kernel: "lanczos3" }).sharpen({ sigma: 0.6, m1: 0.4, m2: 1.2 })
    .jpeg({ quality: 95, chromaSubsampling: "4:4:4", mozjpeg: true }).toBuffer();
}

/** Real-ESRGAN on Replicate: a restoration model that sharpens compression-softened detail without generating new objects. */
async function esrgan(src: Buffer, scale: 2 | 4, token: string, ctx: Ctx) {
  const api = "https://api.replicate.com/v1";
  const auth = { Authorization: `Bearer ${token}` };
  const r = async (url: string, init?: RequestInit) => {
    const res = await fetch(url, { ...init, headers: { ...auth, ...(init?.headers ?? {}) } });
    if (res.status === 401) throw new PermanentError("Replicate rejected the API token. Check it under Admin → Integrations.");
    if (res.status === 402) throw new PermanentError("Replicate says the account needs billing set up or more credit.");
    if (!res.ok) throw new Error(`Replicate ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return res.json();
  };
  const model = await r(`${api}/models/nightmareai/real-esrgan`);
  const version = model.latest_version?.id;
  if (!version) throw new Error("Could not find the current Real-ESRGAN version on Replicate.");

  await ctx.progress(20, "Uploading frame to Replicate");
  const form = new FormData();
  form.append("content", new Blob([new Uint8Array(src)], { type: "image/png" }), "frame.png");
  const file = await r(`${api}/files`, { method: "POST", body: form });

  await ctx.progress(35, `Upscaling ${scale}× with Real-ESRGAN`);
  let pred = await r(`${api}/predictions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Prefer: "wait=60" },
    body: JSON.stringify({ version, input: { image: file.urls.get, scale, face_enhance: false } }),
  });
  const started = Date.now();
  while (["starting", "processing"].includes(pred.status)) {
    if (Date.now() - started > 10 * 60_000) throw new Error("Replicate took longer than 10 minutes.");
    await new Promise((res) => setTimeout(res, 3000));
    pred = await r(pred.urls.get);
    await ctx.progress(Math.min(80, 35 + (Date.now() - started) / 4000), `Upscaling on Replicate (${pred.status})`);
  }
  // Uploaded input is no longer needed.
  fetch(`${api}/files/${file.id}`, { method: "DELETE", headers: auth }).catch(() => {});
  if (pred.status !== "succeeded") throw new Error(`Replicate prediction ${pred.status}: ${pred.error ?? "no details"}`);
  const url = Array.isArray(pred.output) ? pred.output[0] : pred.output;
  const out = await fetch(url);
  if (!out.ok) throw new Error(`Could not download the upscaled image (${out.status}).`);
  return sharp(Buffer.from(await out.arrayBuffer())).jpeg({ quality: 95, chromaSubsampling: "4:4:4", mozjpeg: true }).toBuffer();
}

export async function frameEnhance(job: Job, ctx: Ctx) {
  const { frameId, method } = job.payload as { frameId: string; method: EnhanceMethod };
  if (!(method in ENHANCE_METHODS)) throw new PermanentError(`Unknown enhancement “${method}”.`);
  const f = await db.extractedFrame.findUnique({ where: { id: frameId } });
  if (!f) throw new PermanentError("The frame was deleted.");
  const scale = method === "esrgan-4x" ? 4 : 2;
  if (f.width * scale * f.height * scale > MAX_PIXELS) throw new PermanentError("The result would be larger than 8192×8192. Try 2× instead.");

  await ctx.progress(5, "Reading the original frame");
  const src = await read(f.key);
  let out: Buffer;
  if (method === "lanczos-2x") {
    out = await lanczos(src, f.width);
  } else {
    const token = await getSecret("REPLICATE_API_TOKEN");
    if (!token) throw new PermanentError("AI upscaling needs a Replicate API token. Add one under Admin → Integrations, or use the classic upscale.");
    // PNG keeps the input lossless on the way to the model.
    out = await esrgan(await sharp(src).png().toBuffer(), scale as 2 | 4, token, ctx);
  }

  // Guard: the enhanced image must keep the original framing and colours.
  await ctx.progress(85, "Checking the result matches the original");
  const meta = await sharp(out).metadata();
  const ratioIn = f.width / f.height, ratioOut = (meta.width ?? 1) / (meta.height ?? 1);
  if (Math.abs(ratioIn - ratioOut) > 0.01) throw new PermanentError("The enhanced image changed the framing, so it was discarded.");
  const drift = await colourDrift(src, out);
  if (drift > 12) throw new PermanentError(`The enhanced image shifted colours too much (average difference ${drift.toFixed(1)} of 255), so it was discarded.`);

  const proc = await processImage(out);
  const base = f.key.replace(/\.jpg$/, "") + `-enh-${method}`;
  // Remove any earlier enhancement of this frame.
  for (const k of [f.enhancedKey, ...Object.values((f.enhancedVariants as Record<string, string>) ?? {})]) if (k) await storage.remove(k).catch(() => {});
  const key = `${base}.jpg`;
  await storage.put(key, out, "image/jpeg", out.length);
  const variants: Record<string, string> = {};
  for (const [name, b] of Object.entries(proc.variants)) {
    const k = `${base}-${name}.webp`;
    await storage.put(k, b, "image/webp", b.length);
    variants[name] = k;
  }
  await db.extractedFrame.update({
    where: { id: f.id },
    data: { enhancedKey: key, enhancedVariants: variants, enhancedWidth: meta.width, enhancedHeight: meta.height, enhanceMethod: method },
  });
  return { width: meta.width, height: meta.height, method, colourDrift: Math.round(drift * 10) / 10 };
}

/** Mean per-channel difference (0-255) between the two images at a small common size. */
async function colourDrift(a: Buffer, b: Buffer) {
  const small = async (x: Buffer) => sharp(x).resize(48, 48, { fit: "fill", kernel: "cubic" }).removeAlpha().raw().toBuffer();
  const [la, lb] = await Promise.all([small(a), small(b)]);
  let s = 0;
  for (let i = 0; i < la.length; i++) s += Math.abs(la[i] - lb[i]);
  return s / la.length;
}
