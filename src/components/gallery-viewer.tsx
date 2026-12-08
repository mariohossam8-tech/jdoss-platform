"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X, Maximize2 } from "lucide-react";

export type ViewerItem = { id: string; src: string; thumb: string; kind: "IMAGE" | "VIDEO"; videoSrc?: string; title: string; subtitle?: string; href?: string; w?: number | null; h?: number | null };

export function GalleryViewer({ items, index, onClose }: { items: ViewerItem[]; index: number; onClose: () => void }) {
  const [i, setI] = useState(index);
  const touch = useRef<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const go = useCallback((d: number) => setI((x) => (x + d + items.length) % items.length), [items.length]);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", k);
      document.body.style.overflow = "";
      prev?.focus();
    };
  }, [go, onClose]);
  // preload neighbours
  useEffect(() => {
    [1, -1].forEach((d) => {
      const it = items[(i + d + items.length) % items.length];
      if (it?.kind === "IMAGE") new Image().src = it.src;
    });
  }, [i, items]);
  const it = items[i];
  if (!it) return null;
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Full-screen gallery" className="fixed inset-0 z-[100] flex animate-fade flex-col bg-ink text-ivory">
      <div className="flex items-center justify-between gap-4 px-5 py-4 md:px-8">
        <div className="min-w-0">
          {it.subtitle && <p className="eyebrow truncate text-[10px] text-ivory/50">{it.subtitle}</p>}
          <p className="truncate font-display text-xl md:text-2xl">{it.href ? <Link href={it.href} className="link-line">{it.title}</Link> : it.title}</p>
        </div>
        <div className="flex shrink-0 items-center gap-4">
          <span className="text-xs tabular-nums text-ivory/60" aria-live="polite">{i + 1} / {items.length}</span>
          <button ref={closeRef} type="button" onClick={onClose} className="grid h-11 w-11 place-items-center border border-ivory/20 transition-colors hover:bg-ivory hover:text-ink" aria-label="Close gallery">
            <X className="h-5 w-5" strokeWidth={1.3} />
          </button>
        </div>
      </div>
      <div
        className="relative flex min-h-0 flex-1 items-center justify-center px-2 md:px-20"
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touch.current === null) return;
          const dx = e.changedTouches[0].clientX - touch.current;
          if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
          touch.current = null;
        }}
      >
        {it.kind === "VIDEO" ? (
          <video key={it.id} src={it.videoSrc} poster={it.src} controls autoPlay playsInline className="max-h-full max-w-full" />
        ) : (
          <img key={it.id} src={it.src} alt={it.title} className="max-h-full max-w-full animate-fade object-contain" />
        )}
        {items.length > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} className="absolute left-2 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center bg-ink/40 transition-colors hover:bg-ivory hover:text-ink md:left-6" aria-label="Previous image">
              <ChevronLeft className="h-6 w-6" strokeWidth={1.2} />
            </button>
            <button type="button" onClick={() => go(1)} className="absolute right-2 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center bg-ink/40 transition-colors hover:bg-ivory hover:text-ink md:right-6" aria-label="Next image">
              <ChevronRight className="h-6 w-6" strokeWidth={1.2} />
            </button>
          </>
        )}
      </div>
      {items.length > 1 && (
        <div className="no-scrollbar flex gap-2 overflow-x-auto px-5 py-4 md:justify-center md:px-8">
          {items.map((t, j) => (
            <button key={t.id + j} type="button" onClick={() => setI(j)} aria-label={`Show ${t.title}`} aria-current={j === i}
              className={`h-14 w-20 shrink-0 overflow-hidden transition-opacity ${j === i ? "opacity-100 outline outline-1 outline-offset-2 outline-ivory" : "opacity-40 hover:opacity-80"}`}>
              <img src={t.thumb} alt="" className="h-full w-full object-cover" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body,
  );
}

/** Grid of thumbnails that opens the viewer. Children render the clickable tiles via render prop. */
export function ViewerTrigger({ items, children, className = "", label = "Open full-screen gallery" }: { items: ViewerItem[]; children?: React.ReactNode; className?: string; label?: string }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(0)}>
        {children ?? (<><Maximize2 className="h-4 w-4" strokeWidth={1.4} /> {label}</>)}
      </button>
      {open !== null && <GalleryViewer items={items} index={open} onClose={() => setOpen(null)} />}
    </>
  );
}

export function ViewerGrid({ items, tiles }: { items: ViewerItem[]; tiles: { className: string; node: React.ReactNode; index: number }[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      {tiles.map((t) => (
        <button key={t.index} type="button" className={`${t.className} group img-zoom relative block cursor-zoom-in overflow-hidden text-left`} onClick={() => setOpen(t.index)} aria-label={`Open ${items[t.index]?.title} full screen`}>
          {t.node}
        </button>
      ))}
      {open !== null && <GalleryViewer items={items} index={open} onClose={() => setOpen(null)} />}
    </>
  );
}
