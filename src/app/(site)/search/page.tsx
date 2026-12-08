import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { COLOR_FAMILIES } from "@/lib/catalog";
import { cardInclude, facetValues, filterWhere } from "@/lib/queries";
import { FilterBar } from "@/components/filter-bar";
import { DesignCard } from "@/components/design-card";

export const metadata: Metadata = { title: "Search the archive" };
export const dynamic = "force-dynamic";

export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const lib = sp.library === "WEDDING" || sp.library === "CORPORATE" ? sp.library : undefined;
  const scope: Prisma.DesignWhereInput = { status: "PUBLISHED", coverId: { not: null }, ...(lib ? { library: lib } : {}) };
  const where = { ...scope, ...filterWhere(sp) };
  const [designs, total, facets, cats] = await Promise.all([
    db.design.findMany({ where, include: cardInclude, orderBy: [{ updatedAt: "desc" }], take: 96 }),
    db.design.count({ where }),
    facetValues(scope),
    sp.q ? db.category.findMany({ where: { name: { contains: sp.q, mode: "insensitive" } }, take: 6 }) : Promise.resolve([]),
  ]);
  return (
    <>
      <header className="mx-auto max-w-[1600px] px-6 pb-10 pt-32 md:px-10 md:pt-40">
        <p className="eyebrow text-oxblood">Search</p>
        <h1 className="display mt-4 text-[clamp(3rem,7vw,6.5rem)]">{sp.q ? <>“{sp.q}”</> : sp.tag ? <>#{sp.tag}</> : "The whole archive"}</h1>
        <div className="mt-6 flex gap-5 text-sm">
          {[["", "Everything"], ["WEDDING", "Weddings"], ["CORPORATE", "Corporate"]].map(([v, l]) => {
            const n = new URLSearchParams(Object.entries(sp).filter(([, x]) => x) as [string, string][]);
            if (v) n.set("library", v); else n.delete("library");
            return <Link key={l} href={`?${n}`} className={`eyebrow ${(lib ?? "") === v ? "link-line bg-[length:100%_1px]" : "text-taupe"}`}>{l}</Link>;
          })}
        </div>
        {cats.length > 0 && (
          <p className="mt-6 text-sm text-taupe">Categories: {cats.map((c, i) => <span key={c.id}>{i > 0 && " · "}<Link className="link-line text-ink" href={`/${c.library === "WEDDING" ? "weddings" : "corporate"}/${c.slug}`}>{c.name}</Link></span>)}</p>
        )}
      </header>
      <FilterBar facets={facets} colors={COLOR_FAMILIES} total={total} showViews={false} />
      <section className="mx-auto max-w-[1600px] px-6 py-10 md:px-10">
        {total === 0 ? (
          <p className="py-24 text-center text-taupe">No designs match. Try a broader word, or clear a filter.</p>
        ) : (
          <div className="columns-2 gap-3 md:columns-3 md:gap-5 xl:columns-4">
            {designs.map((d) => <div key={d.id} className="mb-3 break-inside-avoid md:mb-5"><DesignCard d={d} sizes="(min-width:1280px) 25vw, 50vw" /></div>)}
          </div>
        )}
        {total > designs.length && <p className="mt-8 text-center text-sm text-taupe">Showing the latest {designs.length} of {total}. Narrow the search to see more specific results.</p>}
      </section>
    </>
  );
}
