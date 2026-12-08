/** Safe for client and server. Turns a storage key into a URL. */
export function mediaUrl(key: string | null | undefined) {
  if (!key) return "";
  const pub = process.env.NEXT_PUBLIC_MEDIA_BASE_URL;
  return pub ? `${pub.replace(/\/$/, "")}/${key}` : `/media/${key}`;
}

export type Variants = { sm?: string; md?: string; lg?: string };

export function pickVariant(m: { key: string; variants?: unknown; posterKey?: string | null; kind?: string }, size: "sm" | "md" | "lg" = "md") {
  if (m.kind === "VIDEO") return mediaUrl(m.posterKey);
  const v = (m.variants ?? {}) as Variants;
  return mediaUrl(v[size] ?? v.lg ?? v.md ?? m.key);
}
