import Link from "next/link";
import { Plus } from "lucide-react";
import type { Library, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { LIBRARY_META } from "@/lib/catalog";
import { filterWhere } from "@/lib/queries";
import { pickVariant } from "@/lib/media-url";
import { PageHead } from "@/components/admin-ui";
import { DesignGrid } from "./grid";

const PAGE = 60;

export default async function Designs({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const library = (sp.library === "CORPORATE" ? "CORPORATE" : "WEDDING") as Library;
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.DesignWhereInput = {
    library,
    ...(sp.category ? { categoryId: sp.category } : {}),
    ...(sp.status && ["DRAFT", "PUBLISHED", "ARCHIVED"].includes(sp.status) ? { status: sp.status as "DRAFT" } : { status: { not: "ARCHIVED" } }),
    ...(sp.fav ? { isFavorite: true } : {}),
    ...filterWhere({ q: sp.q }),
  };
  const [designs, total, categories, collections] = await Promise.all([
    db.design.findMany({ where, include: { cover: true, category: { select: { name: true } }, _count: { select: { media: true } } }, orderBy: sp.sort === "title" ? { title: "asc" } : { updatedAt: "desc" }, skip: (page - 1) * PAGE, take: PAGE }),
    db.design.count({ where }),
    db.category.findMany({ where: { library }, orderBy: { sortOrder: "asc" }, include: { _count: { select: { designs: true } } } }),
    db.collection.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const allCats = await db.category.findMany({ orderBy: [{ library: "desc" }, { sortOrder: "asc" }], select: { id: true, name: true, library: true } });
  const q = (patch: Record<string, string | null>) => {
    const n = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]);
    Object.entries(patch).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    if (!("page" in patch)) n.delete("page");
    return `?${n.toString()}`;
  };
  return (
    <>
      <PageHead title={LIBRARY_META[library].name} eyebrow={`${total} designs`}>
        <Link href={`/${LIBRARY_META[library].path}`} target="_blank" className="btn-ghost">View on site</Link>
        {can(user.role, "design.edit") && <Link href={`/admin/designs/new?library=${library}${sp.category ? `&category=${sp.category}` : ""}`} className="btn-dark"><Plus className="h-4 w-4" /> New design</Link>}
      </PageHead>
      <div className="grid gap-6 p-6 md:p-10 xl:grid-cols-[240px_1fr]">
        <aside className="space-y-6">
          <form className="flex gap-2" action="/admin/designs">
            <input type="hidden" name="library" value={library} />
            {sp.category && <input type="hidden" name="category" value={sp.category} />}
            <label htmlFor="q" className="sr-only">Search designs</label>
            <input id="q" name="q" defaultValue={sp.q} placeholder="Search…" className="field py-2" />
          </form>
          <div>
            <p className="label">Status</p>
            <div className="flex flex-wrap gap-1.5">
              {[[null, "Active"], ["PUBLISHED", "Published"], ["DRAFT", "Drafts"], ["ARCHIVED", "Archived"]].map(([v, l]) => (
                <Link key={l} href={q({ status: v })} className={`border px-2.5 py-1 text-xs ${(sp.status ?? null) === v ? "border-ink bg-ink text-ivory" : "border-line hover:border-ink"}`}>{l}</Link>
              ))}
              <Link href={q({ fav: sp.fav ? null : "1" })} className={`border px-2.5 py-1 text-xs ${sp.fav ? "border-oxblood bg-oxblood text-ivory" : "border-line hover:border-ink"}`}>♥ Favourites</Link>
            </div>
          </div>
          <nav aria-label="Categories">
            <p className="label">Categories</p>
            <ul className="text-sm">
              <li><Link href={q({ category: null })} className={`flex justify-between px-2 py-1.5 ${!sp.category ? "bg-sand" : "hover:bg-sand/60"}`}><span>All</span></Link></li>
              {categories.map((c) => (
                <li key={c.id}><Link href={q({ category: c.id })} className={`flex justify-between gap-2 px-2 py-1.5 ${sp.category === c.id ? "bg-sand" : "hover:bg-sand/60"}`}><span className="truncate">{c.name}</span><span className="text-xs text-taupe">{c._count.designs}</span></Link></li>
              ))}
            </ul>
          </nav>
        </aside>
        <div>
          <DesignGrid
            designs={designs.map((d) => ({ id: d.id, title: d.title, slug: d.slug, status: d.status, isFavorite: d.isFavorite, isFeatured: d.isFeatured, category: d.category.name, thumb: d.cover ? pickVariant(d.cover, "sm") : null, count: d._count.media, updatedAt: d.updatedAt.toISOString() }))}
            categories={allCats}
            collections={collections}
            canEdit={can(user.role, "design.edit")}
            canDelete={can(user.role, "design.delete")}
            canAI={can(user.role, "ai.run")}
          />
          {total > PAGE && (
            <div className="mt-8 flex items-center justify-between text-sm">
              <span className="text-taupe">Page {page} of {Math.ceil(total / PAGE)}</span>
              <div className="flex gap-2">
                {page > 1 && <Link className="btn-light" href={q({ page: String(page - 1) })}>Previous</Link>}
                {page * PAGE < total && <Link className="btn-light" href={q({ page: String(page + 1) })}>Next</Link>}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
