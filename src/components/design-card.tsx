import Link from "next/link";
import { MediaImg } from "./media-img";
import type { DesignCardData } from "@/lib/queries";

export function DesignCard({ d, sizes, priority, aspect, showCategory = true, index }: { d: DesignCardData; sizes?: string; priority?: boolean; aspect?: string; showCategory?: boolean; index?: number }) {
  return (
    <Link href={`/design/${d.slug}`} className="group img-zoom relative block overflow-hidden bg-sand" aria-label={`${d.title}, ${d.category.name}`}>
      <div className={aspect ? `relative ${aspect}` : ""}>
        <MediaImg media={d.cover} alt={d.title} sizes={sizes} priority={priority} fill={!!aspect} />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/70 via-ink/0 to-ink/0 opacity-0 transition-opacity duration-700 group-hover:opacity-100 group-focus-visible:opacity-100" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-3 p-5 text-ivory opacity-0 transition-all duration-700 ease-[var(--ease-luxe)] group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
        {showCategory && <p className="eyebrow mb-1.5 text-ivory/75">{d.category.name}</p>}
        <p className="font-display text-2xl font-light leading-tight">{d.title}</p>
        {d._count.media > 1 && <p className="mt-1 text-xs text-ivory/70">{d._count.media} images</p>}
      </div>
      {typeof index === "number" && (
        <span className="absolute left-4 top-4 font-display text-sm italic text-ivory/0 transition-colors duration-700 group-hover:text-ivory/90">{String(index + 1).padStart(2, "0")}</span>
      )}
    </Link>
  );
}
