import { pickVariant } from "@/lib/media-url";

type M = { key: string; kind: string; variants?: unknown; posterKey?: string | null; width?: number | null; height?: number | null; blurData?: string | null; alt?: string | null; dominant?: string | null };

/** Responsive image from processed variants with a blurred placeholder and reserved aspect ratio. */
export function MediaImg({
  media, alt, className = "", sizes = "(min-width: 1024px) 33vw, 100vw", priority = false, fill = false, style,
}: { media: M | null | undefined; alt: string; className?: string; sizes?: string; priority?: boolean; fill?: boolean; style?: React.CSSProperties }) {
  if (!media) return <div className={`bg-sand ${className}`} aria-hidden />;
  const v = (media.variants ?? {}) as Record<string, string>;
  const set = media.kind === "IMAGE"
    ? [v.sm && `${pickVariant(media, "sm")} 560w`, v.md && `${pickVariant(media, "md")} 1280w`, v.lg && `${pickVariant(media, "lg")} 2400w`].filter(Boolean).join(", ")
    : undefined;
  return (
    <img
      src={pickVariant(media, "md")}
      srcSet={set || undefined}
      sizes={set ? sizes : undefined}
      alt={media.alt || alt}
      width={media.width ?? undefined}
      height={media.height ?? undefined}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      className={`${fill ? "absolute inset-0 h-full w-full object-cover" : "h-auto w-full"} ${className}`}
      style={{ backgroundColor: media.dominant ?? "#e9e0d2", backgroundImage: media.blurData ? `url(${media.blurData})` : undefined, backgroundSize: "cover", ...style }}
    />
  );
}
