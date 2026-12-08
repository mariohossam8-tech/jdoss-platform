"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { LayoutGrid, Rows3, GalleryHorizontal, Expand, Search, X } from "lucide-react";

type Facets = { style: string[]; theme: string[]; eventType: string[]; setting: string[]; year: string[]; productionType: string[]; color: string[]; tags: string[] };
const SETTING: Record<string, string> = { INDOOR: "Indoor", OUTDOOR: "Outdoor", BOTH: "Indoor & Outdoor" };
export const VIEWS = [
  { key: "masonry", label: "Masonry", Icon: LayoutGrid },
  { key: "editorial", label: "Editorial", Icon: Rows3 },
  { key: "slideshow", label: "Slideshow", Icon: GalleryHorizontal },
  { key: "immersive", label: "Immersive", Icon: Expand },
] as const;

export function FilterBar({ facets, colors, total, showViews = true }: { facets: Facets; colors: { key: string; label: string; swatch: string }[]; total: number; showViews?: boolean }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const [q, setQ] = useState(sp.get("q") ?? "");
  useEffect(() => setQ(sp.get("q") ?? ""), [sp]);

  const set = (k: string, v: string | null) => {
    const n = new URLSearchParams(sp.toString());
    if (v) n.set(k, v);
    else n.delete(k);
    n.delete("page");
    start(() => router.replace(`${path}?${n.toString()}`, { scroll: false }));
  };
  const view = sp.get("view") ?? "masonry";
  const selects: [keyof Facets, string][] = [["style", "Style"], ["theme", "Theme"], ["eventType", "Event type"], ["setting", "Indoor / Outdoor"], ["year", "Year"], ["productionType", "Production"]];
  const active = ["q", "color", "tag", ...selects.map((s) => s[0])].filter((k) => sp.get(k));

  return (
    <div className={`z-30 border-y md:sticky md:top-[64px] border-line bg-ivory/95 backdrop-blur transition-opacity ${pending ? "opacity-70" : ""}`}>
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-5 gap-y-3 px-6 py-3 md:px-10">
        <form role="search" className="flex min-w-[200px] flex-1 items-center gap-2 border-b border-ink/30 focus-within:border-ink md:max-w-xs"
          onSubmit={(e) => { e.preventDefault(); set("q", q.trim() || null); }}>
          <Search className="h-4 w-4 shrink-0 text-taupe" strokeWidth={1.4} aria-hidden />
          <label htmlFor="fb-q" className="sr-only">Search this gallery</label>
          <input id="fb-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search names, tags, materials" className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-stone" />
        </form>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by colour">
          {colors.filter((c) => facets.color.includes(c.key)).map((c) => {
            const on = sp.get("color") === c.key;
            return (
              <button key={c.key} type="button" onClick={() => set("color", on ? null : c.key)} title={c.label} aria-label={`Colour: ${c.label}`} aria-pressed={on}
                className={`grid h-9 w-9 place-items-center rounded-full transition ${on ? "ring-1 ring-ink ring-offset-2 ring-offset-ivory" : "hover:scale-110"}`}>
                <span className="block h-6 w-6 rounded-full border border-ink/10" style={{ background: c.swatch }} />
              </button>
            );
          })}
        </div>
        {selects.filter(([k]) => facets[k].length > 0).map(([k, label]) => (
          <div key={k}>
            <label htmlFor={`fb-${k}`} className="sr-only">{label}</label>
            <select id={`fb-${k}`} value={sp.get(k) ?? ""} onChange={(e) => set(k, e.target.value || null)} className="h-10 border-b border-ink/30 bg-transparent pr-6 text-[12px] uppercase tracking-[0.14em] outline-none focus:border-ink">
              <option value="">{label}</option>
              {facets[k].map((v) => <option key={v} value={v}>{k === "setting" ? SETTING[v] ?? v : v}</option>)}
            </select>
          </div>
        ))}
        {facets.tags.length > 0 && (
          <div>
            <label htmlFor="fb-tag" className="sr-only">Tag</label>
            <select id="fb-tag" value={sp.get("tag") ?? ""} onChange={(e) => set("tag", e.target.value || null)} className="h-10 border-b border-ink/30 bg-transparent pr-6 text-[12px] uppercase tracking-[0.14em] outline-none focus:border-ink">
              <option value="">Tag</option>
              {facets.tags.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>
        )}
        {active.length > 0 && (
          <button type="button" className="flex h-10 items-center gap-1 text-[12px] uppercase tracking-[0.14em] text-oxblood" onClick={() => start(() => router.replace(`${path}${view !== "masonry" ? `?view=${view}` : ""}`, { scroll: false }))}>
            <X className="h-3.5 w-3.5" /> Clear
          </button>
        )}
        <span className="text-xs text-taupe" aria-live="polite">{total} {total === 1 ? "design" : "designs"}</span>
        {showViews && (
          <div className="ml-auto flex items-center border border-line" role="group" aria-label="Gallery view">
            {VIEWS.map(({ key, label, Icon }) => (
              <button key={key} type="button" onClick={() => set("view", key === "masonry" ? null : key)} aria-pressed={view === key} title={label}
                className={`flex h-10 items-center gap-2 px-3 text-[11px] uppercase tracking-[0.16em] transition-colors ${view === key ? "bg-ink text-ivory" : "hover:bg-sand"}`}>
                <Icon className="h-4 w-4" strokeWidth={1.4} /><span className="hidden xl:inline">{label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
