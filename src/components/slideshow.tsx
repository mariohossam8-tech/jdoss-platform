"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import type { ViewerItem } from "./gallery-viewer";

export function Slideshow({ items }: { items: ViewerItem[] }) {
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    if (!playing || items.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % items.length), 5500);
    return () => clearInterval(t);
  }, [playing, items.length]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input,textarea,select")) return;
      if (e.key === "ArrowRight") setI((x) => (x + 1) % items.length);
      if (e.key === "ArrowLeft") setI((x) => (x - 1 + items.length) % items.length);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [items.length]);
  if (!items.length) return null;
  const it = items[i];
  return (
    <section className="relative bg-ink text-ivory" aria-roledescription="carousel" aria-label="Slideshow">
      <div className="relative h-[78svh] min-h-[480px] overflow-hidden">
        {items.map((s, j) => (
          <img key={s.id} src={s.src} alt={j === i ? s.title : ""} aria-hidden={j !== i}
            loading={Math.abs(j - i) <= 1 ? "eager" : "lazy"}
            className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-[1400ms] ${j === i ? "opacity-100" : "opacity-0"}`} />
        ))}
      </div>
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-4 px-6 py-5 md:px-10">
        <div className="min-w-0">
          <p className="eyebrow text-[10px] text-ivory/50">{it.subtitle}</p>
          {it.href ? <Link href={it.href} className="link-line font-display text-2xl">{it.title}</Link> : <p className="font-display text-2xl">{it.title}</p>}
        </div>
        <div className="flex items-center gap-2">
          <span className="mr-3 text-xs tabular-nums text-ivory/60" aria-live="polite">{String(i + 1).padStart(2, "0")} / {String(items.length).padStart(2, "0")}</span>
          <button type="button" className="grid h-11 w-11 place-items-center border border-ivory/25 hover:bg-ivory hover:text-ink" onClick={() => setI((i - 1 + items.length) % items.length)} aria-label="Previous slide"><ChevronLeft className="h-5 w-5" strokeWidth={1.3} /></button>
          <button type="button" className="grid h-11 w-11 place-items-center border border-ivory/25 hover:bg-ivory hover:text-ink" onClick={() => setPlaying(!playing)} aria-label={playing ? "Pause slideshow" : "Play slideshow"}>{playing ? <Pause className="h-4 w-4" strokeWidth={1.3} /> : <Play className="h-4 w-4" strokeWidth={1.3} />}</button>
          <button type="button" className="grid h-11 w-11 place-items-center border border-ivory/25 hover:bg-ivory hover:text-ink" onClick={() => setI((i + 1) % items.length)} aria-label="Next slide"><ChevronRight className="h-5 w-5" strokeWidth={1.3} /></button>
        </div>
      </div>
      <div className="h-px bg-ivory/10"><div className="h-px bg-ivory/70 transition-[width] duration-700" style={{ width: `${((i + 1) / items.length) * 100}%` }} /></div>
    </section>
  );
}
