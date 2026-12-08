import sharp from "sharp";
import type { Job } from "@prisma/client";
import { db } from "../src/lib/db";
import { storage } from "../src/lib/storage";
import { processImage } from "../src/lib/image";
import { getSecret } from "../src/lib/secrets";
import { enqueue } from "../src/lib/jobs";
import { ENHANCE_METHODS, type EnhanceMethod, type StudioSettings } from "../src/lib/video-studio";
import { PermanentError, type Ctx } from "./types";
import { compose, renderPrompt, cinematicGrade } from "./pro-render";

async function read(key: string) {
  const { stream } = await storage.get(key);
  const chunks: Buffer[] = [];
  for await (const c of stream) chunks.push(c as Buffer);
  return Buffer.concat(chunks);
}

const MAX_PIXELS = 8192 * 8192;
const JPEG = { quality: 95, chromaSubsampling: "4:4:4", mozjpeg: true } as const;

/** Classic resampling. Mathematically cannot invent content. */
async function lanczos(src: Buffer, w: number) {
  return sharp(src).resize({ width: w * 2, kernel: "lanczos3" }).sharpen({ sigma: 0.6, m1: 0.4, m2: 1.2 }).jpeg(JPEG).toBuffer();
}

/**
 * Light & clarity correction for video stills. A luminance tone curve is applied and every pixel's
 * R, G and B are scaled by the same factor, so hue and saturation ratios stay as recorded.
 * Shadows are lifted more than highlights (gamma), highlights are protected from clipping,
 * flat areas are denoised and only edges are sharpened. Geometry is untouched.
 */
async function lightAndClarity(src: Buffer) {
  const base = sharp(src).removeAlpha();
  const pre = await base.greyscale().stats();
  const noisy = pre.channels[0].mean < 95 || pre.channels[0].stdev < 40;
  const clean = noisy ? await denoise(src, pre.channels[0].mean < 60 ? 6 : 4) : src;
  const { data, info } = await sharp(clean).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height;
  // luminance histogram
  const hist = new Uint32Array(256);
  for (let i = 0; i < data.length; i += 3) hist[(data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8]++;
  const at = (q: number) => { let c = 0; for (let v = 0; v < 256; v++) { c += hist[v]; if (c >= q * n) return v; } return 255; };
  const black = Math.min(at(0.004), 60), white = Math.max(at(0.997), black + 60);
  let mean = 0;
  for (let v = 0; v < 256; v++) mean += hist[v] * Math.min(1, Math.max(0, (v - black) / (white - black)));
  mean /= n;
  // gamma that moves the average toward a natural midtone, capped so night scenes stay night scenes
  const g = Math.min(1, Math.max(0.55, Math.log(0.42) / Math.log(Math.max(0.02, mean))));
  const lut = new Float32Array(256);
  for (let v = 0; v < 256; v++) {
    const y = Math.min(1, Math.max(0, (v - black) / (white - black)));
    lut[v] = (255 * Math.pow(y, g)) / Math.max(1, v);
  }
  const out = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i += 3) {
    const r = data[i], gg = data[i + 1], b = data[i + 2];
    const y = (r * 77 + gg * 150 + b * 29) / 256;
    const k = lut[y | 0];
    // brightness scales fully; colour distance from grey scales less, so lifted shadows don't turn garish
    const kc = k > 1 ? Math.pow(k, 0.55) : k;
    let R = y * k + (r - y) * kc, G = y * k + (gg - y) * kc, B = y * k + (b - y) * kc;
    const mx = Math.max(R, G, B);
    if (mx > 255) { const yk = Math.min(250, y * k), f = (255 - yk) / Math.max(1, mx - yk); R = yk + (R - yk) * f; G = yk + (G - yk) * f; B = yk + (B - yk) * f; } // protect highlights, same hue
    out[i] = R < 0 ? 0 : R > 255 ? 255 : R; out[i + 1] = G < 0 ? 0 : G > 255 ? 255 : G; out[i + 2] = B < 0 ? 0 : B > 255 ? 255 : B;
  }
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } })
    .sharpen({ sigma: noisy ? 1.2 : 0.9, m1: 0, m2: noisy ? 1.4 : 2, x1: noisy ? 4 : 2 })
    .jpeg(JPEG).toBuffer();
}

/** Edge-preserving spatial denoise (ffmpeg hqdn3d) for noisy low-light video frames. */
async function denoise(src: Buffer, strength: number) {
  const { spawn } = await import("child_process");
  const png = await sharp(src).png({ compressionLevel: 1 }).toBuffer();
  return new Promise<Buffer>((resolve) => {
    const ff = spawn("ffmpeg", ["-v", "error", "-f", "image2pipe", "-c:v", "png", "-i", "pipe:0", "-vf", `hqdn3d=${strength}:${strength * 0.75}:0:0`, "-f", "image2pipe", "-c:v", "png", "pipe:1"]);
    const chunks: Buffer[] = [];
    ff.stdout.on("data", (c: Buffer) => chunks.push(c));
    ff.on("close", (code) => resolve(code === 0 && chunks.length ? Buffer.concat(chunks) : src));
    ff.on("error", () => resolve(src));
    ff.stdin.on("error", () => {});
    ff.stdin.end(png);
  });
}

/** Removes static logos / watermarks found in the video, filling each area from its surroundings (ffmpeg delogo). */
async function removeOverlays(src: Buffer, boxes: { x: number; y: number; w: number; h: number }[]) {
  if (!boxes.length) return src;
  const meta = await sharp(src).metadata();
  const W = meta.width ?? 0, H = meta.height ?? 0;
  const filters = boxes.map((b) => {
    const pad = 0.012;
    let x = Math.floor((b.x - pad) * W), y = Math.floor((b.y - pad) * H);
    let w = Math.ceil((b.w + 2 * pad) * W), h = Math.ceil((b.h + 2 * pad) * H);
    x = Math.max(1, x); y = Math.max(1, y);
    w = Math.min(w, W - x - 2); h = Math.min(h, H - y - 2);
    return w > 4 && h > 4 ? `delogo=x=${x}:y=${y}:w=${w}:h=${h}` : null;
  }).filter(Boolean);
  if (!filters.length) return src;
  const { spawn } = await import("child_process");
  const png = await sharp(src).png({ compressionLevel: 1 }).toBuffer();
  return new Promise<Buffer>((resolve) => {
    const ff = spawn("ffmpeg", ["-v", "error", "-f", "image2pipe", "-c:v", "png", "-i", "pipe:0", "-vf", filters.join(","), "-f", "image2pipe", "-c:v", "png", "pipe:1"]);
    const chunks: Buffer[] = [];
    ff.stdout.on("data", (c: Buffer) => chunks.push(c));
    ff.on("close", (code) => resolve(code === 0 && chunks.length ? Buffer.concat(chunks) : src));
    ff.on("error", () => resolve(src));
    ff.stdin.on("error", () => {});
    ff.stdin.end(png);
  });
}

/* ------------------------------ Replicate ------------------------------ */

async function replicate(model: string, input: (fileUrl: string) => Record<string, unknown>, src: Buffer, token: string, ctx: Ctx, label: string, from: number, to: number) {
  const api = "https://api.replicate.com/v1";
  const auth = { Authorization: `Bearer ${token}` };
  const r = async (url: string, init?: RequestInit) => {
    const res = await fetch(url, { ...init, headers: { ...auth, ...(init?.headers ?? {}) } });
    if (res.status === 401) throw new PermanentError("Replicate rejected the API token. Check it under Admin → Integrations.");
    if (res.status === 402) throw new PermanentError("Replicate says the account needs billing set up or more credit.");
    if (!res.ok) throw new Error(`Replicate ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return res.json();
  };
  const m = await r(`${api}/models/${model}`);
  const version = m.latest_version?.id;
  if (!version) throw new Error(`Could not find the current version of ${model} on Replicate.`);
  const accepted = m.latest_version?.openapi_schema?.components?.schemas?.Input?.properties as Record<string, unknown> | undefined;
  await ctx.progress(from, `${label}: uploading`);
  const form = new FormData();
  form.append("content", new Blob([new Uint8Array(src)], { type: "image/png" }), "frame.png");
  const file = await r(`${api}/files`, { method: "POST", body: form });
  let pred = await r(`${api}/predictions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Prefer: "wait=60" },
    body: JSON.stringify({ version, input: Object.fromEntries(Object.entries(input(file.urls.get)).filter(([k]) => !accepted || k in accepted)) }),
  });
  const started = Date.now();
  while (["starting", "processing"].includes(pred.status)) {
    if (Date.now() - started > 12 * 60_000) throw new Error(`${label} took longer than 12 minutes on Replicate.`);
    await new Promise((res) => setTimeout(res, 3000));
    pred = await r(pred.urls.get);
    await ctx.progress(Math.min(to - 2, from + (Date.now() - started) / 3000), `${label} (${pred.status === "starting" ? "starting the model" : "processing"})`);
  }
  fetch(`${api}/files/${file.id}`, { method: "DELETE", headers: auth }).catch(() => {});
  if (pred.status !== "succeeded") throw new Error(`${label} ${pred.status}: ${pred.error ?? "no details"}`);
  const url = Array.isArray(pred.output) ? pred.output[pred.output.length - 1] : pred.output;
  const out = await fetch(url);
  if (!out.ok) throw new Error(`Could not download the result of ${label} (${out.status}).`);
  return Buffer.from(await out.arrayBuffer());
}

const deblur = (src: Buffer, token: string, ctx: Ctx, from: number, to: number) =>
  replicate("megvii-research/nafnet", (image) => ({ image, task_type: "Image Debluring (REDS)" }), src, token, ctx, "AI deblur", from, to);
const kontext = (src: Buffer, prompt: string, token: string, ctx: Ctx, from: number, to: number) =>
  replicate("black-forest-labs/flux-kontext-pro", (image) => ({ prompt, input_image: image, aspect_ratio: "match_input_image", output_format: "png", safety_tolerance: 2, prompt_upsampling: false }), src, token, ctx, "AI photographic render", from, to);
const esrgan = (src: Buffer, scale: 2 | 4, token: string, ctx: Ctx, from: number, to: number) =>
  replicate("nightmareai/real-esrgan", (image) => ({ image, scale, face_enhance: false }), src, token, ctx, `AI upscale ${scale}×`, from, to);

/* ------------------------------ Guards ------------------------------ */

/** Pearson correlation of greyscale thumbnails: close to 1 when the picture's structure is unchanged. */
async function structure(a: Buffer, b: Buffer) {
  const g = async (x: Buffer) => sharp(x).resize(96, 54, { fit: "fill" }).greyscale().raw().toBuffer();
  const [x, y] = await Promise.all([g(a), g(b)]);
  let mx = 0, my = 0;
  for (let i = 0; i < x.length; i++) { mx += x[i]; my += y[i]; }
  mx /= x.length; my /= y.length;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < x.length; i++) { const dx = x[i] - mx, dy = y[i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
  return sxy / Math.sqrt(sxx * syy || 1);
}

/** Mean per-channel difference (0-255) between the two images at a small common size. */
async function colourDrift(a: Buffer, b: Buffer) {
  const small = async (x: Buffer) => sharp(x).resize(48, 48, { fit: "fill", kernel: "cubic" }).removeAlpha().raw().toBuffer();
  const [la, lb] = await Promise.all([small(a), small(b)]);
  let s = 0;
  for (let i = 0; i < la.length; i++) s += Math.abs(la[i] - lb[i]);
  return s / la.length;
}

/* ------------------------------ Job ------------------------------ */

export async function frameEnhance(job: Job, ctx: Ctx) {
  const { frameId, method } = job.payload as { frameId: string; method: EnhanceMethod };
  if (!(method in ENHANCE_METHODS)) throw new PermanentError(`Unknown enhancement “${method}”.`);
  const f = await db.extractedFrame.findUnique({ where: { id: frameId } });
  if (!f) throw new PermanentError("The frame was deleted.");
  const scale = method === "esrgan-4x" ? 4 : ["esrgan-2x", "lanczos-2x", "ai-restore"].includes(method) ? 2 : 1;
  let reference: Buffer | null = null; // what the result must still look like (the crop, for pro methods)
  if (f.width * scale * f.height * scale > MAX_PIXELS) throw new PermanentError("The result would be larger than 8192×8192. Try a 2× option instead.");

  await ctx.progress(5, "Reading the original frame");
  const src = await read(f.key);
  const needsToken = ENHANCE_METHODS[method].needs;
  const token = needsToken ? await getSecret("REPLICATE_API_TOKEN") : null;
  if (needsToken && !token) throw new PermanentError("This needs a Replicate API token. Add one under Admin → Integrations, or use “Fix light & clarity”.");
  const png = async (b: Buffer) => sharp(b).png().toBuffer();

  let out: Buffer;
  switch (method) {
    case "autofix":
      await ctx.progress(30, "Balancing light and clarity");
      out = await lightAndClarity(src);
      break;
    case "lanczos-2x":
      out = await lanczos(src, f.width);
      break;
    case "pro-render":
    case "pro-local": {
      const project = await db.videoProject.findUnique({ where: { id: f.projectId }, select: { stats: true } });
      const boxes = ((project?.stats ?? {}) as { overlays?: { x: number; y: number; w: number; h: number }[] }).overlays ?? [];
      if (boxes.length) await ctx.progress(6, `Removing ${boxes.length} logo${boxes.length > 1 ? "s" : ""} / watermark${boxes.length > 1 ? "s" : ""}`);
      const clean = await removeOverlays(src, boxes);
      const c = await compose(clean, f.width, f.height, ctx);
      const cropped = await sharp(clean).extract({ left: c.x, top: c.y, width: c.w, height: c.h }).toBuffer();
      reference = cropped;
      let img: Buffer;
      if (method === "pro-render") {
        const rendered = await kontext(await png(cropped), renderPrompt(c), token!, ctx, 15, 62);
        const rw = (await sharp(rendered).metadata()).width ?? 0;
        img = rw < 2200 ? await esrgan(rendered, 2, token!, ctx, 62, 85) : rendered;
      } else {
        await ctx.progress(40, "Balancing light and clarity");
        img = await lightAndClarity(cropped);
        if (c.w < 1800) img = await sharp(img).resize({ width: Math.min(c.w * 2, 3000), kernel: "lanczos3" }).toBuffer();
      }
      await ctx.progress(88, "Applying the cinematic grade");
      out = await cinematicGrade(img, method === "pro-render" ? 0.8 : 1);
      break;
    }
    case "esrgan-2x":
    case "esrgan-4x":
      out = await sharp(await esrgan(await png(src), scale as 2 | 4, token!, ctx, 15, 80)).jpeg(JPEG).toBuffer();
      break;
    case "ai-deblur":
      out = await lightAndClarity(await deblur(await png(src), token!, ctx, 15, 80));
      break;
    case "ai-restore": {
      const sharpFrame = await deblur(await png(src), token!, ctx, 10, 45);
      const up = await esrgan(sharpFrame, 2, token!, ctx, 45, 80);
      await ctx.progress(82, "Balancing light and clarity");
      out = await lightAndClarity(up);
      break;
    }
    default:
      throw new PermanentError("Unknown enhancement.");
  }

  // Guards: same framing, same picture. Pure upscales must also keep colours.
  await ctx.progress(86, "Checking the result matches the original");
  const meta = await sharp(out).metadata();
  const ref = reference ?? src;
  const refMeta = await sharp(ref).metadata();
  const tol = reference ? 0.04 : 0.01; // generative models round sizes to multiples of 16/32
  if (Math.abs((refMeta.width ?? 1) / (refMeta.height ?? 1) - (meta.width ?? 1) / (meta.height ?? 1)) > tol) throw new PermanentError("The enhanced image changed the framing, so it was discarded.");
  const corr = await structure(ref, out);
  const minCorr = method === "pro-render" ? 0.5 : 0.85;
  if (corr < minCorr) throw new PermanentError(`The enhanced image no longer matched the original closely enough (similarity ${(corr * 100).toFixed(0)}%), so it was discarded.`);
  if (["lanczos-2x", "esrgan-2x", "esrgan-4x"].includes(method)) {
    const drift = await colourDrift(src, out);
    if (drift > 12) throw new PermanentError(`The upscale shifted colours too much (average difference ${drift.toFixed(1)} of 255), so it was discarded.`);
  }

  const proc = await processImage(out);
  const base = f.key.replace(/\.jpg$/, "") + `-enh-${method}-${Date.now().toString(36)}`;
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
  return { width: meta.width, height: meta.height, method, similarity: Math.round(corr * 1000) / 1000 };
}

/** Queues the project's automatic fix for every frame in the chosen set. */
export async function queueAutoFix(projectId: string, settings: StudioSettings, createdById: string | null) {
  if (settings.autoFix === "off") return 0;
  let method: EnhanceMethod = settings.autoFix;
  if (ENHANCE_METHODS[method].needs && !(await getSecret("REPLICATE_API_TOKEN"))) method = method === "pro-render" ? "pro-local" : "autofix";
  const frames = await db.extractedFrame.findMany({ where: { projectId, picked: true, enhancedKey: null }, select: { id: true } });
  for (const f of frames) {
    const j = await enqueue("frame.enhance", { projectId, frameId: f.id, method }, createdById, 2);
    await db.extractedFrame.update({ where: { id: f.id }, data: { enhanceJobId: j.id } });
  }
  return frames.length;
}
