import type { Library } from "@prisma/client";

/** What the Video-to-Photography studio looks for. Keys are stable; labels are shown to people. */
export const AREAS = [
  { key: "stage_backdrop", label: "Main stage & backdrop", wedding: "Backdrops", corporate: "Corporate Stage Designs" },
  { key: "entrance", label: "Guest entrance", wedding: "Guest Entrances", corporate: "Entrance Installations" },
  { key: "signage", label: "Welcome signage", wedding: "Welcome Signs", corporate: "Printing & Branding" },
  { key: "centerpieces", label: "Centerpieces", wedding: "Centerpieces", corporate: "Corporate Table Setups" },
  { key: "tables", label: "Table setups", wedding: "Table Setups", corporate: "Corporate Table Setups" },
  { key: "bar", label: "Bars", wedding: "Bars", corporate: "Brand Activations" },
  { key: "ceiling", label: "Ceiling installations", wedding: "Ceiling Installations", corporate: "Lighting & Production" },
  { key: "florals", label: "Floral arrangements", wedding: "Floral Installations", corporate: "Gala Dinners" },
  { key: "dance_floor", label: "Dance floor", wedding: "Dance Floors", corporate: "Set Design" },
  { key: "lounge", label: "Lounge areas", wedding: "Lounge Areas", corporate: "Brand Activations" },
  { key: "surroundings", label: "Venue surroundings", wedding: "Surroundings & Venue Installations", corporate: "Outdoor Events" },
  { key: "lighting", label: "Lighting", wedding: "Lighting Designs", corporate: "Lighting & Production" },
  { key: "registration", label: "Registration & welcome desk", wedding: "Other Creative Installations", corporate: "Registration Areas" },
  { key: "screens", label: "LED, screens & branding", wedding: "Other Creative Installations", corporate: "LED & Screen Designs" },
  { key: "atmosphere", label: "Overall atmosphere", wedding: "Surroundings & Venue Installations", corporate: "Gala Dinners" },
  { key: "details", label: "Production details", wedding: "Other Creative Installations", corporate: "Set Design" },
  { key: "people", label: "People & moments", wedding: null, corporate: null },
] as const;

export type AreaKey = (typeof AREAS)[number]["key"];
export const AREA_KEYS = AREAS.map((a) => a.key) as AreaKey[];
export const AREA_LABEL = Object.fromEntries(AREAS.map((a) => [a.key, a.label])) as Record<string, string>;

export const SHOT_TYPES = ["wide", "medium", "close-up", "detail"] as const;

/** Default library category name for an area, or null when it is not a design subject. */
export function categoryForArea(area: string | null | undefined, library: Library): string | null {
  const a = AREAS.find((x) => x.key === area);
  if (!a) return null;
  return library === "WEDDING" ? a.wedding : a.corporate;
}

export const THOROUGHNESS = {
  fast: { label: "Fast", sampleFps: 2, hint: "2 frames a second. Good for long videos." },
  balanced: { label: "Balanced", sampleFps: 4, hint: "4 frames a second. Recommended." },
  thorough: { label: "Thorough", sampleFps: 8, hint: "8 frames a second. Catches brief, steady moments in fast edits." },
} as const;
export type Thoroughness = keyof typeof THOROUGHNESS;

export type StudioSettings = {
  targetCount: number;
  thoroughness: Thoroughness;
  /** Minimum seconds between two picks from the same continuous shot. */
  minGapSec: number;
  /** Areas to favour when choosing the final set. Empty = no preference. */
  focus: AreaKey[];
  /** Use Claude to recognise areas and judge composition. */
  aiCurate: boolean;
  /** Skip frames where people fill most of the picture. */
  preferDecor: boolean;
  /** Enhancement applied automatically to the chosen set once extraction finishes. */
  autoFix: "off" | "pro-render" | "pro-local" | "autofix" | "ai-deblur" | "ai-restore";
  /** Start and end of the part of the video to analyse, in seconds. Null = whole video. */
  from: number | null;
  to: number | null;
};

export const DEFAULT_SETTINGS: StudioSettings = {
  targetCount: 24,
  thoroughness: "balanced",
  minGapSec: 1.5,
  focus: [],
  aiCurate: true,
  preferDecor: true,
  autoFix: "pro-local",
  from: null,
  to: null,
};

export function parseSettings(raw: unknown): StudioSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const num = (v: unknown, d: number, lo: number, hi: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
  };
  const opt = (v: unknown) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Math.max(0, Number(v)));
  const from = opt(r.from), to = opt(r.to);
  return {
    targetCount: Math.round(num(r.targetCount, DEFAULT_SETTINGS.targetCount, 4, 80)),
    thoroughness: (Object.keys(THOROUGHNESS) as Thoroughness[]).includes(r.thoroughness as Thoroughness) ? (r.thoroughness as Thoroughness) : "balanced",
    minGapSec: num(r.minGapSec, DEFAULT_SETTINGS.minGapSec, 0.3, 10),
    focus: Array.isArray(r.focus) ? (r.focus.filter((f) => AREA_KEYS.includes(f as AreaKey)) as AreaKey[]) : [],
    aiCurate: r.aiCurate === undefined ? true : !!r.aiCurate && r.aiCurate !== "false",
    preferDecor: r.preferDecor === undefined ? true : !!r.preferDecor && r.preferDecor !== "false",
    autoFix: (["off", "pro-render", "pro-local", "autofix", "ai-deblur", "ai-restore"] as const).includes(r.autoFix as never) ? (r.autoFix as StudioSettings["autoFix"]) : "pro-local",
    from,
    to: to !== null && from !== null && to <= from ? null : to,
  };
}

export type StudioStats = {
  sampled?: number;
  shots?: number;
  segments?: number;
  candidates?: number;
  rejectedBlur?: number;
  rejectedExposure?: number;
  rejectedDuplicate?: number;
  aiModel?: string;
  aiFrames?: number;
  aiSkipped?: string;
  cropped?: string;
  lowQuality?: boolean;
  autoFixed?: number;
  /** Static logos / watermarks found in the footage, as fractions of the frame. */
  overlays?: { x: number; y: number; w: number; h: number }[];
};

export const STATUS_TEXT: Record<string, string> = {
  QUEUED: "Waiting for the worker",
  ANALYZING: "Analysing the video",
  CURATING: "Claude is reviewing the frames",
  READY: "Ready to review",
  FAILED: "Failed",
};

export const ENHANCE_METHODS = {
  "pro-render": { label: "Pro render (paid AI)", hint: "Reframes the shot, removes Instagram logos, captions and overlays, and re-renders it as a professional photograph with a cinematic grade. The decor is kept as it is.", needs: "REPLICATE_API_TOKEN" },
  "pro-local": { label: "Studio finish (free)", hint: "Removes fixed logos and watermarks, reframes, fixes light, reduces noise, upscales and applies a cinematic grade. Runs on your own server at no cost.", needs: null },
  autofix: { label: "Fix light & clarity", hint: "Brightens dark frames, balances contrast, reduces video noise and sharpens. Colours keep their hue; nothing is added or removed.", needs: null },
  "ai-deblur": { label: "AI deblur + light fix", hint: "NAFNet, a model trained on video footage, removes motion blur and camera shake, then light and contrast are balanced.", needs: "REPLICATE_API_TOKEN" },
  "ai-restore": { label: "AI full restore", hint: "AI deblur, then AI upscale 2× (Real-ESRGAN), then light and contrast. Best for print. Slowest.", needs: "REPLICATE_API_TOKEN" },
  "lanczos-2x": { label: "Upscale 2×, classic (no AI)", hint: "Lanczos resampling with light sharpening. Cannot add or change anything.", needs: null },
  "esrgan-2x": { label: "Upscale 2×, AI (Real-ESRGAN)", hint: "Restores fine detail lost to video compression. Keeps shapes, colours and layout.", needs: "REPLICATE_API_TOKEN" },
  "esrgan-4x": { label: "Upscale 4×, AI (Real-ESRGAN)", hint: "Largest print size. Best on sharp, well-lit frames.", needs: "REPLICATE_API_TOKEN" },
} as const;
export type EnhanceMethod = keyof typeof ENHANCE_METHODS;

export function fmtTime(sec: number) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${m}:${r.toFixed(1).padStart(4, "0")}`;
}
