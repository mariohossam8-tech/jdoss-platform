import { spawn, execFile } from "child_process";
import { promisify } from "util";
import sharp from "sharp";
import type { Job } from "@prisma/client";
import { db } from "../src/lib/db";
import { storage } from "../src/lib/storage";
import { processImage } from "../src/lib/image";
import { getSecret } from "../src/lib/secrets";
import { enqueue } from "../src/lib/jobs";
import { parseSettings, THOROUGHNESS, type StudioStats } from "../src/lib/video-studio";
import { localCopy } from "./files";
import { queueAutoFix } from "./frame-enhance";
import { PermanentError, type Ctx } from "./types";

const run = promisify(execFile);

/* ------------------------------------------------------------------ */
/* Probing                                                              */
/* ------------------------------------------------------------------ */

type Probe = { width: number; height: number; fps: number; duration: number; crop?: string };

export async function probe(file: string): Promise<Probe> {
  const { stdout } = await run("ffprobe", [
    "-v", "error", "-select_streams", "v:0",
    "-show_entries", "stream=width,height,avg_frame_rate,r_frame_rate:stream_tags=rotate:stream_side_data=rotation:format=duration",
    "-of", "json", file,
  ]);
  const j = JSON.parse(stdout) as {
    streams?: { width: number; height: number; avg_frame_rate?: string; r_frame_rate?: string; tags?: { rotate?: string }; side_data_list?: { rotation?: number }[] }[];
    format?: { duration?: string };
  };
  const s = j.streams?.[0];
  if (!s?.width) throw new PermanentError("This file has no readable video stream.");
  const rot = Math.abs(Number(s.tags?.rotate ?? s.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0)) % 180;
  const rate = (r?: string) => {
    const [a, b] = (r ?? "0/1").split("/").map(Number);
    return b ? a / b : 0;
  };
  const fps = rate(s.avg_frame_rate) || rate(s.r_frame_rate) || 25;
  const duration = Number(j.format?.duration ?? 0);
  if (!duration) throw new PermanentError("Could not read the video duration. The file may be incomplete.");
  return rot === 90 ? { width: s.height, height: s.width, fps, duration } : { width: s.width, height: s.height, fps, duration };
}

/** Finds letterbox / pillarbox black bars so photographs are not framed with them. */
async function detectCrop(file: string, p: Probe, from: number, to: number): Promise<Probe> {
  const span = Math.max(1, to - from);
  const step = Math.max(1, span / 40);
  try {
    const { stderr } = await run("ffmpeg", [
      "-v", "info", "-nostdin", ...(from > 0 ? ["-ss", from.toFixed(2)] : []), "-i", file, "-t", span.toFixed(2),
      "-an", "-sn", "-vf", `fps=${(1 / step).toFixed(4)},cropdetect=limit=24:round=2:reset=0`, "-f", "null", "-",
    ], { maxBuffer: 16 * 1024 * 1024 });
    const all = [...stderr.matchAll(/crop=(\d+):(\d+):(\d+):(\d+)/g)];
    const last = all[all.length - 1];
    if (!last) return p;
    const [w, h, x, y] = last.slice(1).map(Number);
    const kept = (w * h) / (p.width * p.height);
    if (kept > 0.97 || w < p.width * 0.2 || h < p.height * 0.2 || w < 160 || h < 160) return p;
    return { ...p, width: w, height: h, crop: `crop=${w}:${h}:${x}:${y}` };
  } catch {
    return p;
  }
}

/* ------------------------------------------------------------------ */
/* Image metrics on 8-bit greyscale buffers                             */
/* ------------------------------------------------------------------ */

/** Variance of the Laplacian: the standard focus / motion-blur measure. Higher = sharper. */
export function laplacianVariance(g: Uint8Array | Buffer, w: number, h: number) {
  let sum = 0, sq = 0, n = 0;
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const i = row + x;
      const v = g[i - w] + g[i + w] + g[i - 1] + g[i + 1] - 4 * g[i];
      sum += v; sq += v * v; n++;
    }
  }
  const mean = sum / n;
  return sq / n - mean * mean;
}

function exposureStats(g: Uint8Array, hist: Float64Array) {
  let sum = 0, dark = 0, bright = 0;
  hist.fill(0);
  for (let i = 0; i < g.length; i++) {
    const v = g[i];
    sum += v;
    if (v < 10) dark++;
    else if (v > 245) bright++;
    hist[v >> 4]++;
  }
  for (let i = 0; i < 16; i++) hist[i] /= g.length;
  return { mean: sum / g.length, dark: dark / g.length, bright: bright / g.length };
}

/** 9×8 difference hash from a small box-filtered thumbnail. */
function dhash(g: Uint8Array, w: number, h: number) {
  const cols = 9, rows = 8, cells = new Float64Array(cols * rows);
  for (let cy = 0; cy < rows; cy++)
    for (let cx = 0; cx < cols; cx++) {
      const x0 = Math.floor((cx * w) / cols), x1 = Math.floor(((cx + 1) * w) / cols);
      const y0 = Math.floor((cy * h) / rows), y1 = Math.floor(((cy + 1) * h) / rows);
      let s = 0, n = 0;
      for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { s += g[y * w + x]; n++; }
      cells[cy * cols + cx] = s / Math.max(1, n);
    }
  let hi = 0, lo = 0;
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < 8; x++) {
      const bit = cells[y * cols + x] > cells[y * cols + x + 1] ? 1 : 0;
      const idx = y * 8 + x;
      if (idx < 32) lo |= bit << idx;
      else hi |= bit << (idx - 32);
    }
  return [hi >>> 0, lo >>> 0] as const;
}

const popcount = (n: number) => {
  n = n - ((n >>> 1) & 0x55555555);
  n = (n & 0x33333333) + ((n >>> 2) & 0x33333333);
  return (((n + (n >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
};
export const hamming = (a: readonly [number, number], b: readonly [number, number]) => popcount(a[0] ^ b[0]) + popcount(a[1] ^ b[1]);

/* ------------------------------------------------------------------ */
/* Pass 1: decode the whole video at low resolution and measure          */
/* ------------------------------------------------------------------ */

type Sample = {
  idx: number;
  t: number;
  sharp: number;
  mean: number;
  dark: number;
  bright: number;
  motion: number;
  cut: number;
  hash: readonly [number, number];
};

async function analyse(file: string, p: Probe, sampleFps: number, from: number, to: number, ctx: Ctx): Promise<{ samples: Sample[]; overlays: Box[] }> {
  const W = p.width >= p.height ? 640 : 360;
  const H = Math.round((W * p.height) / p.width / 2) * 2;
  const frameBytes = W * H;
  const span = to - from;
  const args = [
    "-v", "error", "-nostdin",
    ...(from > 0 ? ["-ss", from.toFixed(3)] : []),
    "-i", file,
    ...(to < p.duration ? ["-t", span.toFixed(3)] : []),
    "-an", "-sn", "-vf", `${p.crop ? p.crop + "," : ""}fps=${sampleFps},scale=${W}:${H}:flags=area,format=gray`,
    "-f", "rawvideo", "pipe:1",
  ];
  const ff = spawn("ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"] });
  let stderr = "";
  ff.stderr.on("data", (d) => (stderr = (stderr + d).slice(-4000)));

  const samples: Sample[] = [];
  const hist = new Float64Array(16), prevHist = new Float64Array(16);
  let prevThumb: Uint8Array | null = null;
  let pending: Buffer = Buffer.alloc(0);
  let lastReport = 0;
  const expected = Math.max(1, Math.floor(span * sampleFps));
  // Per-pixel statistics for finding static overlays (logos, watermarks, usernames)
  const sum = new Float32Array(frameBytes), sumSq = new Float32Array(frameBytes), edge = new Float32Array(frameBytes);

  const handle = async (frame: Buffer) => {
    const idx = samples.length;
    const t = from + idx / sampleFps;
    const g = new Uint8Array(frame.buffer, frame.byteOffset, frameBytes);
    const { mean, dark, bright } = exposureStats(g, hist);
    for (let i = 0; i < frameBytes - W - 1; i++) {
      const v = g[i];
      sum[i] += v; sumSq[i] += v * v;
      edge[i] += Math.abs(v - g[i + 1]) + Math.abs(v - g[i + W]);
    }
    // 80×45 thumbnail for motion (mean absolute difference between consecutive samples)
    const tw = 80, th = Math.max(2, Math.round((80 * H) / W));
    const thumb = new Uint8Array(tw * th);
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) thumb[y * tw + x] = g[Math.floor((y * H) / th) * W + Math.floor((x * W) / tw)];
    let motion = 0, cut = 0;
    if (prevThumb) {
      let d = 0;
      for (let i = 0; i < thumb.length; i++) d += Math.abs(thumb[i] - prevThumb[i]);
      motion = d / thumb.length;
      let hd = 0;
      for (let i = 0; i < 16; i++) hd += Math.abs(hist[i] - prevHist[i]);
      cut = hd; // 0..2
    }
    prevThumb = thumb;
    prevHist.set(hist);
    samples.push({ idx, t, sharp: laplacianVariance(g, W, H), mean, dark, bright, motion, cut, hash: dhash(g, W, H) });
    if (idx - lastReport >= sampleFps * 5) {
      lastReport = idx;
      await ctx.progress(5 + Math.min(55, (idx / expected) * 55), `Analysing frames: ${Math.min(100, Math.round((idx / expected) * 100))}% of the video`);
    }
  };

  for await (const chunk of ff.stdout) {
    pending = pending.length ? Buffer.concat([pending, chunk as Buffer]) : (chunk as Buffer);
    while (pending.length >= frameBytes) {
      const frame = Buffer.from(pending.subarray(0, frameBytes));
      pending = pending.subarray(frameBytes);
      await handle(frame);
    }
  }
  const code: number = await new Promise((r) => (ff.exitCode !== null ? r(ff.exitCode) : ff.on("close", r)));
  if (code !== 0 && !samples.length) throw new Error(`ffmpeg could not decode the video: ${stderr.trim().split("\n").pop()}`);
  if (!samples.length) throw new PermanentError("No frames could be read from this video.");
  return { samples, overlays: findOverlays(sum, sumSq, edge, samples, W, H) };
}

export type Box = { x: number; y: number; w: number; h: number }; // fractions of the (cropped) frame

/**
 * A logo or watermark burned into a video stays still while the picture moves underneath it:
 * pixels with near-zero change over time and consistently strong edges. Only small regions in the
 * outer part of the frame are treated as overlays, and only when the footage itself moves enough.
 */
function findOverlays(sum: Float32Array, sumSq: Float32Array, edge: Float32Array, samples: Sample[], W: number, H: number): Box[] {
  const n = samples.length;
  if (n < 12) return [];
  const motions = samples.map((s) => s.motion).sort((a, b) => a - b);
  if (motions[Math.floor(motions.length / 2)] < 2.5) return []; // static footage: can't tell overlay from decor
  const B = 4, bw = Math.floor(W / B), bh = Math.floor(H / B);
  const flag = new Uint8Array(bw * bh);
  for (let by = 0; by < bh; by++)
    for (let bx = 0; bx < bw; bx++) {
      let hits = 0;
      for (let y = by * B; y < by * B + B; y++)
        for (let x = bx * B; x < bx * B + B; x++) {
          const i = y * W + x;
          const m = sum[i] / n, sd = Math.sqrt(Math.max(0, sumSq[i] / n - m * m)), e = edge[i] / n;
          if (sd < 9 && e > 14) hits++;
        }
      if (hits >= 3) flag[by * bw + bx] = 1;
    }
  // dilate once so letters join into one region
  const dil = new Uint8Array(flag.length);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    if (!flag[y * bw + x]) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const yy = y + dy, xx = x + dx;
      if (yy >= 0 && yy < bh && xx >= 0 && xx < bw) dil[yy * bw + xx] = 1;
    }
  }
  const seen = new Uint8Array(dil.length);
  const boxes: (Box & { area: number })[] = [];
  for (let start = 0; start < dil.length; start++) {
    if (!dil[start] || seen[start]) continue;
    let x0 = bw, y0 = bh, x1 = 0, y1 = 0, area = 0;
    const stack = [start]; seen[start] = 1;
    while (stack.length) {
      const c = stack.pop()!, cx = c % bw, cy = (c / bw) | 0;
      area++; x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y0 = Math.min(y0, cy); y1 = Math.max(y1, cy);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy, ni = ny * bw + nx;
        if (nx >= 0 && nx < bw && ny >= 0 && ny < bh && dil[ni] && !seen[ni]) { seen[ni] = 1; stack.push(ni); }
      }
    }
    const box = { x: x0 / bw, y: y0 / bh, w: (x1 - x0 + 1) / bw, h: (y1 - y0 + 1) / bh, area: area / (bw * bh) };
    const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    const nearEdge = cx < 0.3 || cx > 0.7 || cy < 0.25 || cy > 0.75;
    if (box.area >= 0.0015 && box.area <= 0.08 && box.w < 0.6 && box.h < 0.35 && nearEdge) boxes.push(box);
  }
  return boxes.sort((a, b) => b.area - a.area).slice(0, 4).map(({ x, y, w, h }) => ({ x, y, w, h }));
}

/* ------------------------------------------------------------------ */
/* Pass 2: segment into shots and pick candidates                       */
/* ------------------------------------------------------------------ */

const pct = (arr: number[], q: number) => {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))))];
};

type Candidate = Sample & { shot: number; tech: number };

function selectCandidates(samples: Sample[], minGapSec: number, limit: number, stats: StudioStats) {
  // Shot boundaries: a large jump in brightness distribution, or a big pixel change with a moderate one.
  const motions = samples.map((s) => s.motion).filter((m) => m > 0);
  const motionHi = Math.max(28, pct(motions, 0.97));
  let shot = 0;
  const shotOf: number[] = [];
  samples.forEach((s, i) => {
    if (i > 0 && (s.cut > 0.55 || (s.motion > motionHi && s.cut > 0.25))) shot++;
    shotOf.push(shot);
  });
  stats.shots = shot + 1;

  // Sharpness is judged relative to this video (compression and resolution vary a lot between sources).
  const logSharp = samples.map((s) => Math.log1p(s.sharp));
  const sharpLo = pct(logSharp, 0.15), sharpHi = pct(logSharp, 0.95);
  const motionMed = Math.max(1, pct(motions.length ? motions : [1], 0.5));
  const tech = (s: Sample, i: number) => {
    const sharpN = Math.max(0, Math.min(1, (logSharp[i] - sharpLo) / Math.max(0.01, sharpHi - sharpLo)));
    const expo = 1 - Math.min(1, Math.abs(s.mean - 118) / 118) ** 2;
    const clipPenalty = Math.min(1, s.bright * 2.5 + Math.max(0, s.dark - 0.5));
    const steady = 1 / (1 + s.motion / (motionMed * 2));
    return 0.55 * sharpN + 0.2 * expo + 0.25 * steady - 0.35 * clipPenalty;
  };

  // Within each shot, walk through time and open a new segment whenever the view has drifted
  // (a pan reaching a new area) or the minimum gap has passed. Each segment yields its best frame.
  const segments: Candidate[][] = [];
  let cur: Candidate[] = [];
  let anchor: Sample | null = null;
  samples.forEach((s, i) => {
    const c: Candidate = { ...s, shot: shotOf[i], tech: tech(s, i) };
    const newShot = cur.length && cur[cur.length - 1].shot !== c.shot;
    const drifted = anchor && hamming(anchor.hash, s.hash) > 18;
    const long = anchor && s.t - anchor.t > Math.max(minGapSec, 4);
    if (newShot || drifted || long) {
      segments.push(cur);
      cur = [];
      anchor = null;
    }
    if (!anchor) anchor = s;
    cur.push(c);
  });
  if (cur.length) segments.push(cur);
  stats.segments = segments.length;

  let rejectedBlur = 0, rejectedExposure = 0, rejectedDuplicate = 0;
  const blurFloor = pct(logSharp, 0.2);
  const best: Candidate[] = [];
  for (const seg of segments) {
    // Skip the first/last sample of a shot when possible: transitions and fades live there.
    const inner = seg.length > 3 ? seg.slice(1, -1) : seg;
    const ok = inner.filter((c) => {
      return logSharp[c.idx] >= blurFloor;
    });
    if (!ok.length) { rejectedBlur++; continue; }
    // Only frames that are essentially black or white (fades, flashes) are discarded; dark venues are kept
    // and scored lower, because they can be brightened afterwards.
    const usable = ok.filter((c) => c.mean > 6 && c.mean < 250 && c.dark < 0.97 && c.bright < 0.9);
    if (!usable.length) { rejectedExposure++; continue; }
    best.push(usable.reduce((a, b) => (b.tech > a.tech ? b : a)));
  }

  // Remove near-duplicates, keeping the stronger frame. Same-shot frames need to differ more.
  best.sort((a, b) => b.tech - a.tech);
  const kept: Candidate[] = [];
  for (const c of best) {
    const dup = kept.some((k) => {
      const d = hamming(k.hash, c.hash);
      return d <= 6 || (k.shot === c.shot && (d <= 16 || Math.abs(k.t - c.t) < minGapSec));
    });
    if (dup) rejectedDuplicate++;
    else kept.push(c);
  }
  Object.assign(stats, { rejectedBlur, rejectedExposure, rejectedDuplicate });
  if (!kept.length) {
    // Never come back empty-handed: take the best moments of the whole film, spaced apart.
    stats.lowQuality = true;
    const pool = samples.map((s) => ({ ...s, shot: shotOf[s.idx], tech: tech(s, s.idx) })).filter((c) => c.mean > 3 && c.mean < 252).sort((a, b) => b.tech - a.tech);
    for (const c of pool) {
      if (kept.length >= limit) break;
      if (kept.some((k) => Math.abs(k.t - c.t) < Math.max(minGapSec, 1) || hamming(k.hash, c.hash) <= 6)) continue;
      kept.push(c);
    }
  }
  // Keep the strongest, then return them in time order.
  return kept.slice(0, limit).sort((a, b) => a.t - b.t);
}

/* ------------------------------------------------------------------ */
/* Pass 3: full-resolution extraction with sub-sample refinement        */
/* ------------------------------------------------------------------ */

/**
 * Decodes the original-resolution frames in a short window around t and keeps the sharpest one.
 * The pixels are exactly what the camera recorded (no filters besides colour conversion).
 */
async function grabSharpest(file: string, p: Probe, t: number, windowFrames: number) {
  const half = windowFrames / 2 / p.fps;
  const start = Math.max(0, t - half);
  const W = p.width, H = p.height, bytes = W * H * 3;
  const ff = spawn("ffmpeg", [
    "-v", "error", "-nostdin", "-ss", start.toFixed(3), "-i", file, "-frames:v", String(windowFrames),
    "-an", "-sn", ...(p.crop ? ["-vf", p.crop] : []), "-pix_fmt", "rgb24", "-f", "rawvideo", "pipe:1",
  ], { stdio: ["ignore", "pipe", "pipe"] });
  let stderr = "";
  ff.stderr.on("data", (d) => (stderr = (stderr + d).slice(-2000)));
  // Fill one preallocated frame at a time and keep only the sharpest so far (bounded memory, even for 4K).
  let cur: Buffer = Buffer.allocUnsafe(bytes), fill = 0, count = 0;
  let best: Buffer | null = null, bestT = start, bestScore = -1;
  const score = async (buf: Buffer) => {
    const { data, info } = await sharp(buf, { raw: { width: W, height: H, channels: 3 } })
      .resize({ width: Math.min(W, 960) }).greyscale().raw().toBuffer({ resolveWithObject: true });
    return laplacianVariance(data, info.width, info.height);
  };
  for await (const chunk of ff.stdout) {
    let c = chunk as Buffer, off = 0;
    while (off < c.length) {
      const n = Math.min(bytes - fill, c.length - off);
      c.copy(cur, fill, off, off + n);
      fill += n; off += n;
      if (fill === bytes) {
        const sc = await score(cur);
        if (sc > bestScore) {
          const prev = best;
          best = cur; bestScore = sc; bestT = start + count / p.fps;
          cur = prev ?? Buffer.allocUnsafe(bytes);
        }
        count++; fill = 0;
      }
    }
    c = Buffer.alloc(0);
  }
  await new Promise((r) => (ff.exitCode !== null ? r(null) : ff.on("close", r)));
  if (!best) throw new Error(`Could not decode a frame at ${t.toFixed(2)}s: ${stderr.trim().split("\n").pop() ?? ""}`);
  return { raw: best, t: bestT, sharpness: bestScore };
}

/* ------------------------------------------------------------------ */
/* Job                                                                  */
/* ------------------------------------------------------------------ */

export async function videoExtract(job: Job, ctx: Ctx) {
  const { projectId } = job.payload as { projectId: string };
  const project = await db.videoProject.findUnique({ where: { id: projectId } });
  if (!project) throw new PermanentError("This extraction was deleted.");
  const settings = parseSettings(project.settings);
  const fail = async (msg: string) => db.videoProject.update({ where: { id: projectId }, data: { status: "FAILED", error: msg } });

  try {
    await db.videoProject.update({ where: { id: projectId }, data: { status: "ANALYZING", error: null, jobId: job.id } });
    await ctx.progress(2, "Reading the video");
    const { file, cleanup } = await localCopy(project.videoKey);
    try {
      const raw = await probe(file);
      const from = Math.min(settings.from ?? 0, raw.duration - 0.5);
      const to = Math.min(settings.to ?? raw.duration, raw.duration);
      if (to - from < 1) throw new PermanentError("The selected part of the video is shorter than one second.");
      await ctx.progress(3, "Checking for black bars");
      const p = await detectCrop(file, raw, from, to);

      // Poster for the project list.
      let posterKey = project.posterKey;
      if (!posterKey) {
        const { raw } = await grabSharpest(file, p, from + (to - from) * 0.2, 1);
        const poster = await sharp(raw, { raw: { width: p.width, height: p.height, channels: 3 } }).resize({ width: 960 }).webp({ quality: 80 }).toBuffer();
        posterKey = `media/studio/${projectId}/poster.webp`;
        await storage.put(posterKey, poster, "image/webp", poster.length);
      }
      await db.videoProject.update({ where: { id: projectId }, data: { width: p.width, height: p.height, fps: p.fps, durationSec: p.duration, posterKey } });

      // Clear frames from an earlier run with different settings.
      const old = await db.extractedFrame.findMany({ where: { projectId } });
      for (const f of old) for (const k of frameKeys(f)) await storage.remove(k).catch(() => {});
      await db.extractedFrame.deleteMany({ where: { projectId } });

      const sampleFps = THOROUGHNESS[settings.thoroughness].sampleFps;
      const stats: StudioStats = p.crop ? { cropped: `${raw.width}×${raw.height} → ${p.width}×${p.height}` } : {};
      const { samples, overlays } = await analyse(file, p, sampleFps, from, to, ctx);
      if (overlays.length) stats.overlays = overlays;
      stats.sampled = samples.length;

      // Keep more candidates than requested so curation has real choices.
      const limit = Math.min(120, Math.max(settings.targetCount * (settings.aiCurate ? 3 : 1.5), settings.targetCount + 8));
      const cands = selectCandidates(samples, settings.minGapSec, Math.round(limit), stats);
      stats.candidates = cands.length;
      if (!cands.length) throw new PermanentError("No frames could be taken from this video: it appears to be entirely black or white.");
      await ctx.progress(62, `Extracting ${cands.length} full-resolution frames`);

      const window = Math.max(1, Math.min(7, Math.round(p.fps / sampleFps)));
      for (let i = 0; i < cands.length; i++) {
        const c = cands[i];
        const grab = await grabSharpest(file, p, c.t, p.width * p.height > 4096 * 2160 ? Math.min(window, 3) : window);
        const jpeg = await sharp(grab.raw, { raw: { width: p.width, height: p.height, channels: 3 } })
          .jpeg({ quality: 95, chromaSubsampling: "4:4:4", mozjpeg: true }).toBuffer();
        const proc = await processImage(jpeg);
        const base = `media/studio/${projectId}/f${String(i).padStart(3, "0")}-${Math.round(grab.t * 1000)}`;
        const key = `${base}.jpg`;
        await storage.put(key, jpeg, "image/jpeg", jpeg.length);
        const variants: Record<string, string> = {};
        for (const [name, b] of Object.entries(proc.variants)) {
          const k = `${base}-${name}.webp`;
          await storage.put(k, b, "image/webp", b.length);
          variants[name] = k;
        }
        await db.extractedFrame.create({
          data: {
            projectId, timeSec: grab.t, shotIndex: c.shot, key, variants, width: p.width, height: p.height,
            blurData: proc.blurData, palette: proc.palette, sharpness: Math.round(Math.log1p(grab.sharpness) * 100) / 100,
            exposure: Math.round(c.mean), techScore: c.tech, score: c.tech,
          },
        });
        if (i % 3 === 0 || i === cands.length - 1) await ctx.progress(62 + ((i + 1) / cands.length) * 33, `Extracted ${i + 1} of ${cands.length} frames`);
      }

      // Without curation the technical ranking decides; spread picks across the timeline.
      const key = settings.aiCurate ? await getSecret("ANTHROPIC_API_KEY") : null;
      if (settings.aiCurate && !key) stats.aiSkipped = "No Anthropic API key is configured, so frames were ranked on sharpness, exposure and steadiness only.";
      if (!key) {
        await pickTechnical(projectId, settings.targetCount);
        stats.autoFixed = await queueAutoFix(projectId, settings, job.createdById);
      }
      await db.videoProject.update({ where: { id: projectId }, data: { stats, status: key ? "CURATING" : "READY" } });
      if (key) await enqueue("video.curate", { projectId }, job.createdById);
      return { ...stats, duration: p.duration, resolution: `${p.width}×${p.height}` };
    } finally {
      await cleanup();
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (e instanceof PermanentError || job.attempts >= job.maxAttempts) await fail(msg);
    throw e;
  }
}

export async function pickTechnical(projectId: string, target: number) {
  const frames = await db.extractedFrame.findMany({ where: { projectId }, orderBy: { techScore: "desc" } });
  const ids = frames.slice(0, target).map((f) => f.id);
  await db.extractedFrame.updateMany({ where: { projectId }, data: { picked: false } });
  await db.extractedFrame.updateMany({ where: { id: { in: ids } }, data: { picked: true } });
}

export function frameKeys(f: { key: string; variants: unknown; enhancedKey: string | null; enhancedVariants: unknown }) {
  return [f.key, ...Object.values((f.variants as Record<string, string>) ?? {}), ...(f.enhancedKey ? [f.enhancedKey] : []), ...Object.values((f.enhancedVariants as Record<string, string>) ?? {})];
}
