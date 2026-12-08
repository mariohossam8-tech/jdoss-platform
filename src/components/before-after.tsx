"use client";
import { useState } from "react";

export function BeforeAfter({ before, after, beforeLabel = "Before", afterLabel = "After", alt }: { before: string; after: string; beforeLabel?: string; afterLabel?: string; alt: string }) {
  const [pos, setPos] = useState(50);
  return (
    <div className="relative select-none overflow-hidden bg-sand">
      <img src={after} alt={`${alt}, ${afterLabel.toLowerCase()}`} className="block h-auto w-full" />
      <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        <img src={before} alt={`${alt}, ${beforeLabel.toLowerCase()}`} className="block h-full w-full object-cover" />
      </div>
      <div className="pointer-events-none absolute inset-y-0 w-px bg-ivory shadow-[0_0_0_1px_rgba(0,0,0,.15)]" style={{ left: `${pos}%` }}>
        <span className="absolute top-1/2 left-1/2 grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-ivory bg-ink/50 text-ivory backdrop-blur">↔</span>
      </div>
      <span className="eyebrow absolute left-4 top-4 bg-ink/60 px-2 py-1 text-[10px] text-ivory">{beforeLabel}</span>
      <span className="eyebrow absolute right-4 top-4 bg-ink/60 px-2 py-1 text-[10px] text-ivory">{afterLabel}</span>
      <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(+e.target.value)} aria-label="Comparison position"
        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0" />
    </div>
  );
}
