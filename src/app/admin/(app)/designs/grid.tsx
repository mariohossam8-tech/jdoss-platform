"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Heart, Star, Check } from "lucide-react";
import { bulkDesigns, toggleDesignFlag } from "../../actions";
import { Badge } from "@/components/admin-ui";

type D = { id: string; title: string; slug: string; status: string; isFavorite: boolean; isFeatured: boolean; category: string; thumb: string | null; count: number; updatedAt: string };

export function DesignGrid({ designs, categories, collections, canEdit, canDelete, canAI }: {
  designs: D[]; categories: { id: string; name: string; library: string }[]; collections: { id: string; name: string }[]; canEdit: boolean; canDelete: boolean; canAI: boolean;
}) {
  const router = useRouter();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const run = (op: string, arg?: string) => {
    if (op === "delete" && !confirmDelete(sel.size)) return;
    start(async () => {
      const r = await bulkDesigns([...sel], op, arg);
      setMsg(r.error ? { ok: false, text: r.error } : { ok: true, text: r.message ?? "Done." });
      if (!r.error) setSel(new Set());
      router.refresh();
    });
  };
  const flag = (id: string, f: "isFavorite" | "isFeatured") => start(async () => { await toggleDesignFlag(id, f); router.refresh(); });

  if (!designs.length) return <div className="border border-dashed border-line bg-ivory p-16 text-center text-taupe">No designs here yet.</div>;
  return (
    <>
      {canEdit && (
        <div className={`sticky top-0 z-20 mb-4 flex flex-wrap items-center gap-2 border border-line bg-ivory px-4 py-3 text-sm lg:top-0 ${pending ? "opacity-60" : ""}`} role="toolbar" aria-label="Bulk actions">
          <button type="button" className="mr-2 text-xs underline" onClick={() => setSel(sel.size === designs.length ? new Set() : new Set(designs.map((d) => d.id)))}>
            {sel.size === designs.length ? "Clear selection" : "Select all on page"}
          </button>
          <span className="mr-auto text-xs text-taupe" aria-live="polite">{sel.size} selected</span>
          {sel.size > 0 && (
            <>
              <button type="button" className="btn-ghost min-h-9 px-3" onClick={() => run("publish")}>Publish</button>
              <button type="button" className="btn-ghost min-h-9 px-3" onClick={() => run("archive")}>Archive</button>
              <button type="button" className="btn-ghost min-h-9 px-3" onClick={() => run("favorite")}>♥ Favourite</button>
              <button type="button" className="btn-ghost min-h-9 px-3" onClick={() => run("feature")}>★ Feature</button>
              <label className="sr-only" htmlFor="bulk-move">Move to category</label>
              <select id="bulk-move" className="field w-auto py-1.5 text-xs" value="" onChange={(e) => e.target.value && run("move", e.target.value)}>
                <option value="">Move to…</option>
                {["WEDDING", "CORPORATE"].map((lib) => (
                  <optgroup key={lib} label={lib === "WEDDING" ? "Wedding" : "Corporate"}>
                    {categories.filter((c) => c.library === lib).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </optgroup>
                ))}
              </select>
              <label className="sr-only" htmlFor="bulk-col">Add to collection</label>
              <select id="bulk-col" className="field w-auto py-1.5 text-xs" value="" onChange={(e) => e.target.value && run("collect", e.target.value)}>
                <option value="">Add to collection…</option>
                {collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              {canAI && <button type="button" className="btn-ghost min-h-9 px-3" onClick={() => run("autotag")}>AI analyse</button>}
              {canDelete && <button type="button" className="btn-danger min-h-9 px-3" onClick={() => run("delete")}>Delete</button>}
            </>
          )}
        </div>
      )}
      {msg && <p role="status" className={`mb-4 px-4 py-2 text-sm ${msg.ok ? "bg-success/10 text-success" : "bg-danger/10 text-danger"}`}>{msg.text}</p>}
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
        {designs.map((d) => {
          const on = sel.has(d.id);
          return (
            <li key={d.id} className={`group relative border bg-ivory transition-colors ${on ? "border-ink" : "border-line"}`}>
              <Link href={`/admin/designs/${d.id}`} className="block">
                <div className="relative aspect-[4/5] overflow-hidden bg-sand">
                  {d.thumb ? <img src={d.thumb} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" /> : <span className="grid h-full place-items-center text-xs text-taupe">No image</span>}
                </div>
                <div className="p-3">
                  <p className="truncate text-sm">{d.title}</p>
                  <p className="mt-0.5 flex items-center justify-between gap-2 text-xs text-taupe"><span className="truncate">{d.category}</span><span>{d.count} files</span></p>
                  <div className="mt-2"><Badge s={d.status} /></div>
                </div>
              </Link>
              {canEdit && (
                <>
                  <button type="button" onClick={() => toggle(d.id)} aria-pressed={on} aria-label={`Select ${d.title}`}
                    className={`absolute left-2 top-2 grid h-8 w-8 place-items-center border transition ${on ? "border-ink bg-ink text-ivory" : "border-ivory/80 bg-ink/20 text-transparent opacity-100 md:opacity-0 md:group-hover:opacity-100"}`}>
                    <Check className="h-4 w-4" />
                  </button>
                  <div className="absolute right-2 top-2 flex flex-col gap-1">
                    <button type="button" onClick={() => flag(d.id, "isFavorite")} aria-pressed={d.isFavorite} aria-label={d.isFavorite ? "Remove from favourites" : "Add to favourites"} className="grid h-8 w-8 place-items-center bg-ivory/90">
                      <Heart className={`h-4 w-4 ${d.isFavorite ? "fill-oxblood text-oxblood" : "text-ink"}`} strokeWidth={1.5} />
                    </button>
                    <button type="button" onClick={() => flag(d.id, "isFeatured")} aria-pressed={d.isFeatured} aria-label={d.isFeatured ? "Remove from featured" : "Feature on the website"} title="Featured on the home page" className="grid h-8 w-8 place-items-center bg-ivory/90">
                      <Star className={`h-4 w-4 ${d.isFeatured ? "fill-gold text-gold" : "text-ink"}`} strokeWidth={1.5} />
                    </button>
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function confirmDelete(n: number) {
  return window.confirm(`Delete ${n} design${n === 1 ? "" : "s"} and all their files? This cannot be undone. Archive instead if you may need them later.`);
}
