import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { COLOR_FAMILIES, LIBRARY_META, libraryFromPath } from "@/lib/catalog";
import { cardInclude, facetValues, filterWhere, type DesignFilters } from "@/lib/queries";
import { designsToItems } from "@/lib/viewer-items";
import { FilterBar } from "@/components/filter-bar";
import { DesignCard } from "@/components/design-card";
import { Slideshow } from "@/components/slideshow";
import { Immersive } from "@/components/immersive";
import { Reveal } from "@/components/reveal";

export const dynamic = "force-dynamic";
const PAGE = 48;

type P = { params: Promise<{ library: string; category: string }>; searchParams: Promise<Record<string, string | undefined>> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { library, category } = await params;
  const lib = libraryFromPath(library);
  if (!lib) return {};
  if (category === "all") return { title: `All designs · ${LIBRARY_META[lib].name}` };
  const c = await db.category.findUnique({ where: { library_slug: { library: lib, slug: category } } });
  return c ? { title: c.name, description: c.description ?? undefined } : {};
}

export default async function CategoryPage({ params, searchParams }: P) {
  const { library: libPath, category: slug } = await params;
  const sp = await searchParams;
  const lib = libraryFromPath(libPath);
  if (!lib) notFound();
  const cat = slug === "all" ? null : await db.category.findUnique({ where: { library_slug: { library: lib, slug } } });
  if (slug !== "all" && !cat) notFound();

  const scope: Prisma.DesignWhereInput = { library: lib, status: "PUBLISHED", coverId: { not: null }, ...(cat ? { categoryId: cat.id } : {}) };
  const filters: DesignFilters = { q: sp.q, color: sp.color, style: sp.style, theme: sp.theme, eventType: sp.eventType, setting: sp.setting, year: sp.year, productionType: sp.productionType, tag: sp.tag };
  const where = { ...scope, ...filterWhere(filters) };
  const page = Math.max(1, Number(sp.page) || 1);
  const view = sp.view ?? "masonry";
  const take = view === "slideshow" || view === "immersive" ? 200 : PAGE * page;
  const [designs, total, facets, siblings] = await Promise.all([
    db.design.findMany({ where, include: cardInclude, orderBy: [{ isFeatured: "desc" }, { sortOrder: "asc" }, { createdAt: "desc" }], take }),
    db.design.count({ where }),
    facetValues(scope),
    db.category.findMany({ where: { library: lib }, orderBy: { sortOrder: "asc" }, select: { name: true, slug: true } }),
  ]);
  const items = designsToItems(designs);
  const title = cat?.name ?? "All Designs";
  const nextHref = (() => {
    const n = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]);
    n.set("page", String(page + 1));
    return `?${n.toString()}`;
  })();

  return (
    <>
      <header className="mx-auto max-w-[1600px] px-6 pb-10 pt-32 md:px-10 md:pt-40">
        <nav aria-label="Breadcrumb" className="eyebrow flex flex-wrap gap-2 text-[10px] text-taupe">
          <Link href={`/${libPath}`} className="link-line">{LIBRARY_META[lib].short}</Link><span aria-hidden>/</span><span aria-current="page" className="text-ink">{title}</span>
        </nav>
        <div className="mt-6 grid gap-8 md:grid-cols-12 md:items-end">
          <h1 className={`display text-[clamp(3rem,7vw,7rem)] md:col-span-8 ${lib === "CORPORATE" ? "uppercase" : ""}`}>{title}</h1>
          {cat?.description && <p className="max-w-md text-[15px] leading-relaxed text-taupe md:col-span-4">{cat.description}</p>}
        </div>
        <nav aria-label="Categories" className="no-scrollbar -mx-6 mt-10 flex gap-6 overflow-x-auto px-6 md:mx-0 md:px-0">
          <Link href={`/${libPath}/all`} className={`eyebrow shrink-0 py-2 text-[10px] ${!cat ? "text-ink link-line bg-[length:100%_1px]" : "text-taupe hover:text-ink"}`}>All</Link>
          {siblings.map((s) => (
            <Link key={s.slug} href={`/${libPath}/${s.slug}`} aria-current={s.slug === slug ? "page" : undefined}
              className={`eyebrow shrink-0 py-2 text-[10px] ${s.slug === slug ? "text-ink link-line" : "text-taupe hover:text-ink"}`}>{s.name}</Link>
          ))}
        </nav>
      </header>

      <FilterBar facets={facets} colors={COLOR_FAMILIES} total={total} />

      {total === 0 ? (
        <div className="mx-auto max-w-[1600px] px-6 py-32 text-center md:px-10">
          <p className="display text-4xl">Nothing here yet.</p>
          <p className="mt-3 text-taupe">{Object.values(filters).some(Boolean) ? "No designs match these filters. Try clearing one." : "This gallery is waiting for its first design."}</p>
        </div>
      ) : view === "slideshow" ? (
        <Slideshow items={items} />
      ) : view === "immersive" ? (
        <Immersive items={items} />
      ) : view === "editorial" ? (
        <section className="mx-auto max-w-[1600px] px-6 py-12 md:px-10">
          <div className="grid grid-cols-1 gap-x-6 gap-y-16 md:grid-cols-12">
            {designs.map((d, i) => {
              const pat = i % 5;
              const span = ["md:col-span-8", "md:col-span-4 md:mt-40", "md:col-span-5", "md:col-span-7 md:mt-24", "md:col-span-6 md:col-start-4"][pat];
              const aspect = ["aspect-[3/2]", "aspect-[3/4]", "aspect-[4/5]", "aspect-[3/2]", "aspect-[16/10]"][pat];
              return (
                <Reveal key={d.id} className={span}>
                  <DesignCard d={d} aspect={aspect} sizes="(min-width:768px) 60vw, 100vw" showCategory={!cat} index={i} />
                  <div className="mt-4 flex items-baseline justify-between gap-4 border-b border-line pb-4">
                    <Link href={`/design/${d.slug}`} className="font-display text-2xl hover:text-oxblood">{d.title}</Link>
                    <span className="text-xs text-taupe">{d.eventName ?? d.category.name}</span>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </section>
      ) : (
        <section className="mx-auto max-w-[1600px] px-6 py-10 md:px-10">
          <div className="columns-2 gap-3 md:columns-3 md:gap-5 xl:columns-4">
            {designs.map((d, i) => (
              <div key={d.id} className="mb-3 break-inside-avoid md:mb-5">
                <DesignCard d={d} priority={i < 4} showCategory={!cat} sizes="(min-width:1280px) 25vw, (min-width:768px) 33vw, 50vw" />
              </div>
            ))}
          </div>
        </section>
      )}
      {(view === "masonry" || view === "editorial") && designs.length < total && (
        <div className="pb-20 text-center">
          <Link href={nextHref} scroll={false} className="btn-light">Show more · {total - designs.length} remaining</Link>
        </div>
      )}
    </>
  );
}
