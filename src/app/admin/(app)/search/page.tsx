import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { filterWhere } from "@/lib/queries";
import { pickVariant } from "@/lib/media-url";
import { PageHead, Badge } from "@/components/admin-ui";

export default async function AdminSearch({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireUser();
  const q = (await searchParams).q?.trim() ?? "";
  const [designs, cats, cols] = q
    ? await Promise.all([
        db.design.findMany({ where: { ...filterWhere({ q }) }, include: { cover: true, category: true }, take: 60, orderBy: { updatedAt: "desc" } }),
        db.category.findMany({ where: { OR: [{ name: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }] } }),
        db.collection.findMany({ where: { OR: [{ name: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }] } }),
      ])
    : [[], [], []];
  return (
    <>
      <PageHead title="Search everything" eyebrow="Designs, categories, collections, tags, notes" />
      <div className="p-6 md:p-10">
        <form className="flex max-w-2xl gap-2" role="search">
          <label htmlFor="as-q" className="sr-only">Search</label>
          <input id="as-q" name="q" defaultValue={q} autoFocus placeholder="Try “drapery”, “burgundy”, “2027 ideas”, an event name…" className="field" />
          <button className="btn-dark">Search</button>
        </form>
        {q && (
          <div className="mt-8 space-y-8">
            {(cats.length > 0 || cols.length > 0) && (
              <div className="flex flex-wrap gap-2 text-sm">
                {cats.map((c) => <Link key={c.id} href={`/admin/designs?library=${c.library}&category=${c.id}`} className="border border-line bg-ivory px-3 py-1.5 hover:border-ink">Category · {c.name}</Link>)}
                {cols.map((c) => <Link key={c.id} href={`/admin/collections/${c.id}`} className="border border-line bg-ivory px-3 py-1.5 hover:border-ink">Collection · {c.name}</Link>)}
              </div>
            )}
            <p className="text-sm text-taupe">{designs.length} designs{designs.length === 60 ? " (first 60)" : ""}</p>
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5 2xl:grid-cols-7">
              {designs.map((d) => (
                <li key={d.id} className="border border-line bg-ivory">
                  <Link href={`/admin/designs/${d.id}`} className="block">
                    <span className="block aspect-[4/5] overflow-hidden bg-sand">{d.cover && <img src={pickVariant(d.cover, "sm")} alt="" className="h-full w-full object-cover" loading="lazy" />}</span>
                    <span className="block p-2"><span className="block truncate text-sm">{d.title}</span><span className="flex items-center justify-between text-xs text-taupe"><span className="truncate">{d.category.name}</span><Badge s={d.status} /></span></span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </>
  );
}
