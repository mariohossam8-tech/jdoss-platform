import { mediaUrl, pickVariant } from "./media-url";
import type { ViewerItem } from "@/components/gallery-viewer";

type M = { id: string; key: string; kind: "IMAGE" | "VIDEO"; variants: unknown; posterKey: string | null; width: number | null; height: number | null };

export function mediaToItem(m: M, title: string, subtitle?: string, href?: string): ViewerItem {
  return {
    id: m.id, kind: m.kind, title, subtitle, href, w: m.width, h: m.height,
    src: pickVariant(m, "lg"), thumb: pickVariant(m, "sm"),
    videoSrc: m.kind === "VIDEO" ? mediaUrl(m.key) : undefined,
  };
}

export function designsToItems(ds: { slug: string; title: string; cover: M | null; category: { name: string } }[]) {
  return ds.filter((d) => d.cover).map((d) => mediaToItem(d.cover!, d.title, d.category.name, `/design/${d.slug}`));
}
