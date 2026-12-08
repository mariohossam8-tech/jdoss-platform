import sharp from "sharp";

const toHex = (r: number, g: number, b: number) =>
  "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");

/** Simple k-means over a downsampled image. Returns hex colours ordered by coverage. */
export async function extractPalette(input: Buffer, k = 6) {
  const { data } = await sharp(input).rotate().resize(64, 64, { fit: "inside" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const px: number[][] = [];
  for (let i = 0; i < data.length; i += 3) px.push([data[i], data[i + 1], data[i + 2]]);
  let cents = Array.from({ length: k }, (_, i) => px[Math.floor(((i + 0.5) * px.length) / k)].slice());
  let assign = new Array(px.length).fill(0);
  for (let it = 0; it < 12; it++) {
    assign = px.map((p) => {
      let best = 0, bd = Infinity;
      cents.forEach((c, j) => {
        const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
        if (d < bd) { bd = d; best = j; }
      });
      return best;
    });
    cents = cents.map((c, j) => {
      const m = px.filter((_, i) => assign[i] === j);
      if (!m.length) return c;
      return [0, 1, 2].map((ch) => m.reduce((s, p) => s + p[ch], 0) / m.length);
    });
  }
  const counts = cents.map((_, j) => assign.filter((a) => a === j).length);
  const out: string[] = [];
  cents
    .map((c, j) => ({ c, n: counts[j] }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .forEach(({ c }) => {
      // drop near-duplicates
      if (!out.some((h) => {
        const r = parseInt(h.slice(1, 3), 16), g = parseInt(h.slice(3, 5), 16), b = parseInt(h.slice(5, 7), 16);
        return Math.abs(r - c[0]) + Math.abs(g - c[1]) + Math.abs(b - c[2]) < 36;
      })) out.push(toHex(c[0], c[1], c[2]));
    });
  return out.slice(0, 5);
}

export const VARIANT_WIDTHS = { sm: 560, md: 1280, lg: 2400 } as const;

/** Produces web variants (AVIF-quality WebP), blur placeholder and palette. Never alters content, only resizes. */
export async function processImage(input: Buffer) {
  const img = sharp(input, { failOn: "none" }).rotate();
  const meta = await img.metadata();
  const w = meta.autoOrient?.width ?? meta.width ?? 0;
  const h = meta.autoOrient?.height ?? meta.height ?? 0;
  const variants: Record<string, Buffer> = {};
  for (const [name, width] of Object.entries(VARIANT_WIDTHS)) {
    if (name !== "sm" && w && w < width * 0.8 && name === "lg") continue;
    variants[name] = await sharp(input, { failOn: "none" })
      .rotate()
      .resize({ width: Math.min(width, w || width), withoutEnlargement: true })
      .webp({ quality: name === "sm" ? 76 : 84 })
      .toBuffer();
  }
  const blur = await sharp(input, { failOn: "none" }).rotate().resize(16, 16, { fit: "inside" }).webp({ quality: 40 }).toBuffer();
  const palette = await extractPalette(input);
  return {
    width: w,
    height: h,
    variants,
    blurData: `data:image/webp;base64,${blur.toString("base64")}`,
    palette,
    dominant: palette[0] ?? null,
  };
}
