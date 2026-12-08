import Anthropic from "@anthropic-ai/sdk";
import sharp from "sharp";
import { getSecret } from "../src/lib/secrets";
import type { Ctx } from "./types";

/* ------------------------------------------------------------------ */
/* 1. Composition: where to crop, and what overlays to remove           */
/* ------------------------------------------------------------------ */

export type Composition = { x: number; y: number; w: number; h: number; aspect: string; overlays: string[]; subject: string; source: "claude" | "centred" };

const ASPECTS: Record<string, number> = { "3:2": 3 / 2, "4:5": 4 / 5, "16:9": 16 / 9, "1:1": 1, "2:3": 2 / 3 };

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["subject", "aspect", "left", "top", "width", "height", "overlays"],
  properties: {
    subject: { type: "string", description: "The main design element(s) the photograph should be about" },
    aspect: { type: "string", enum: Object.keys(ASPECTS) },
    left: { type: "number", description: "Crop left edge as a fraction 0-1 of image width" },
    top: { type: "number", description: "Crop top edge as a fraction 0-1 of image height" },
    width: { type: "number", description: "Crop width as a fraction 0-1 of image width" },
    height: { type: "number", description: "Crop height as a fraction 0-1 of image height" },
    overlays: { type: "array", items: { type: "string" }, description: "Each non-photographic overlay to remove: watermark, social-media logo, username, caption, subtitle, timestamp, UI element; with its position. Empty if none." },
  },
} as const;

/** Claude frames the shot like a photographer: the key installation, clean edges, no overlays at the borders. */
async function claudeComposition(img: Buffer, w: number, h: number, apiKey: string): Promise<Composition | null> {
  const md = await sharp(img).resize({ width: 1280, withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
  const client = new Anthropic({ apiKey });
  const res = await client.beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 2000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
    messages: [{
      role: "user",
      content: [
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: md.toString("base64") } },
        { type: "text", text: `This is a still from an event video (${w}×${h}) filmed by a luxury event design studio. Recompose it as a professional photographer would frame the decor:
- Pick the aspect ratio that suits the subject (3:2 or 16:9 for wide scenes, 4:5 or 2:3 for tall installations, 1:1 for centred details).
- Choose a crop that makes the key design element the clear subject, with balanced margins and a level, deliberate composition. Keep the whole installation inside the crop.
- Exclude black bars, blurred edges and overlays that sit near the borders where you can do so without cutting the design.
- List every non-photographic overlay still visible (social-media logos, watermarks, usernames, captions, stickers, timestamps).
Return the crop as fractions of the full image.` },
      ],
    }],
  } as Anthropic.Beta.MessageCreateParamsNonStreaming);
  const text = res.content.find((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")?.text;
  if (!text) return null;
  const o = JSON.parse(text) as { subject: string; aspect: string; left: number; top: number; width: number; height: number; overlays: string[] };
  const ratio = ASPECTS[o.aspect] ?? w / h;
  // clamp to the image and force the requested aspect around the box centre
  let cw = Math.max(0.3, Math.min(1, o.width)) * w, ch = Math.max(0.3, Math.min(1, o.height)) * h;
  const cx = (Math.max(0, Math.min(1, o.left)) * w) + cw / 2, cy = (Math.max(0, Math.min(1, o.top)) * h) + ch / 2;
  if (cw / ch > ratio) cw = ch * ratio; else ch = cw / ratio;
  if (cw > w) { cw = w; ch = cw / ratio; }
  if (ch > h) { ch = h; cw = ch * ratio; }
  const x = Math.round(Math.max(0, Math.min(w - cw, cx - cw / 2))), y = Math.round(Math.max(0, Math.min(h - ch, cy - ch / 2)));
  return { x, y, w: Math.round(cw), h: Math.round(ch), aspect: o.aspect, overlays: o.overlays ?? [], subject: o.subject ?? "", source: "claude" };
}

/** Without Claude: trim a thin border (where corner logos, black edges and blurred borders sit), keeping the frame's shape. */
function centredComposition(w: number, h: number): Composition {
  const cw = Math.round(w * 0.94), ch = Math.round(h * 0.94);
  return { x: Math.round((w - cw) / 2), y: Math.round((h - ch) / 2), w: cw, h: ch, aspect: `${w}:${h}`, overlays: [], subject: "", source: "centred" };
}

export async function compose(img: Buffer, w: number, h: number, ctx: Ctx): Promise<Composition> {
  const key = await getSecret("ANTHROPIC_API_KEY");
  if (key) {
    try {
      await ctx.progress(8, "Claude is framing the shot");
      const c = await claudeComposition(img, w, h, key);
      if (c) return c;
    } catch (e) {
      console.error("composition fallback:", e instanceof Error ? e.message : e);
    }
  }
  await ctx.progress(8, "Framing the shot");
  return centredComposition(w, h);
}

/* ------------------------------------------------------------------ */
/* 2. The photographic rendering prompt                                 */
/* ------------------------------------------------------------------ */

export function renderPrompt(c: Composition) {
  const overlays = c.overlays.length ? ` Remove these overlays completely and reconstruct what is behind them naturally: ${c.overlays.join("; ")}.` : "";
  return `Turn this frame from an event video into a professional photograph of the same scene, as if shot by a high-end wedding and event photographer on a full-frame camera with a prime lens.
Remove every watermark, Instagram or TikTok logo, username, caption, subtitle, sticker, timestamp and any other text or graphic overlaid on the video.${overlays}
Remove video artefacts: motion blur, compression blocks, banding and noise. Render crisp fine detail, natural depth, clean highlights and rich shadows, with a refined cinematic colour grade.
Keep the event design exactly as it is: the same installations, flowers, furniture, fabrics, structures, lighting fixtures, colours, materials, proportions and arrangement, seen from the same viewpoint. Do not add, remove, move or restyle any decor element. Do not change people's faces.${c.subject ? ` The subject is: ${c.subject}.` : ""}`;
}

/* ------------------------------------------------------------------ */
/* 3. Cinematic finishing grade (local, deterministic)                  */
/* ------------------------------------------------------------------ */

/**
 * Soft S-curve on luminance (hue-preserving), lifted blacks for a filmic toe, warm highlights /
 * cool shadows at low strength, and a gentle vignette.
 */
export async function cinematicGrade(src: Buffer, strength = 1) {
  const { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const lut = new Float32Array(256);
  for (let v = 0; v < 256; v++) {
    const x = v / 255;
    const s = x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x); // smoothstep-like S
    const curved = x + (s - x) * 0.35 * strength;
    const toe = 0.035 * strength + curved * (1 - 0.05 * strength); // lifted blacks, soft roll-off
    lut[v] = Math.max(0, Math.min(1, toe)) * 255;
  }
  const out = Buffer.alloc(data.length);
  const cx = W / 2, cy = H / 2, maxD = Math.hypot(cx, cy);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const l = (r * 77 + g * 150 + b * 29) / 256;
      const nl = lut[l | 0];
      const k = nl / Math.max(1, l);
      let R = r * k, B = b * k;
      const G = g * k;
      // split tone: highlights warm, shadows cool
      const t = nl / 255;
      const warm = (t - 0.5) * 2 * 6 * strength;
      R += warm; B -= warm;
      // vignette
      const d = Math.hypot(x - cx, y - cy) / maxD;
      const v = 1 - 0.22 * strength * Math.pow(Math.max(0, d - 0.35) / 0.65, 2);
      out[i] = Math.max(0, Math.min(255, R * v));
      out[i + 1] = Math.max(0, Math.min(255, G * v));
      out[i + 2] = Math.max(0, Math.min(255, B * v));
    }
  }
  return sharp(out, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 95, chromaSubsampling: "4:4:4", mozjpeg: true }).toBuffer();
}
