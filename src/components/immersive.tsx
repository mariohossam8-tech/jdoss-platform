"use client";
import { useState } from "react";
import { GalleryViewer, type ViewerItem } from "./gallery-viewer";

/** Full-bleed stacked panels; any panel opens the full-screen viewer. */
export function Immersive({ items }: { items: ViewerItem[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="bg-ink">
      {items.map((it, i) => (
        <button key={it.id} type="button" onClick={() => setOpen(i)} className="group relative block h-[92svh] w-full cursor-zoom-in overflow-hidden text-left" aria-label={`Open ${it.title} full screen`}>
          <img src={it.src} alt={it.title} loading={i < 2 ? "eager" : "lazy"} className="absolute inset-0 h-full w-full object-cover transition-transform duration-[2000ms] ease-[var(--ease-luxe)] group-hover:scale-[1.03]" />
          <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-transparent to-transparent" />
          <div className="absolute bottom-0 left-0 p-6 text-ivory md:p-12">
            <p className="font-display text-lg italic text-ivory/70">{String(i + 1).padStart(2, "0")}</p>
            <p className="display text-4xl md:text-6xl">{it.title}</p>
            {it.subtitle && <p className="eyebrow mt-3 text-ivory/70">{it.subtitle}</p>}
          </div>
        </button>
      ))}
      {open !== null && <GalleryViewer items={items} index={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
