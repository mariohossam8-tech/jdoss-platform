import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Pencil } from "lucide-react";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { LIBRARY_META, SETTING_LABEL } from "@/lib/catalog";
import { cardInclude } from "@/lib/queries";
import { mediaToItem } from "@/lib/viewer-items";
import { pickVariant } from "@/lib/media-url";
import { ViewerGrid, ViewerTrigger } from "@/components/gallery-viewer";
import { MediaImg } from "@/components/media-img";
import { DesignCard } from "@/components/design-card";
import { BeforeAfter } from "@/components/before-after";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ slug: string }> };

async function load(slug: string) {
  return db.design.findUnique({
    where: { slug },
    include: { category: true, cover: true, media: { orderBy: { sortOrder: "asc" } }, collections: { include: { collection: true } } },
  });
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const d = await load((await params).slug);
  if (!d || d.status !== "PUBLISHED") return {};
  return { title: d.title, description: d.description ?? `${d.category.name} by JDOSS Events`, openGraph: { images: d.cover ? [pickVariant(d.cover, "md")] : [] } };
}

export default async function DesignPage({ params }: P) {
  const d = await load((await params).slug);
  const user = await currentUser();
  if (!d || (d.status !== "PUBLISHED" && !user)) notFound();
  const staff = can(user?.role, "production.view");
  const libPath = LIBRARY_META[d.library].path;
  const gallery = d.media.filter((m) => m.role === "GALLERY");
  const refs = d.media.filter((m) => m.role === "REFERENCE");
  const before = d.media.find((m) => m.role === "BEFORE");
  const after = d.media.find((m) => m.role === "AFTER");
  const items = gallery.map((m) => mediaToItem(m, d.title, d.category.name));
  const [related, siblings] = await Promise.all([
    db.design.findMany({ where: { categoryId: d.categoryId, status: "PUBLISHED", id: { not: d.id }, coverId: { not: null } }, include: cardInclude, orderBy: [{ isFeatured: "desc" }, { sortOrder: "asc" }], take: 4 }),
    db.design.findMany({ where: { categoryId: d.categoryId, status: "PUBLISHED" }, select: { slug: true, title: true }, orderBy: [{ isFeatured: "desc" }, { sortOrder: "asc" }, { createdAt: "desc" }] }),
  ]);
  const idx = siblings.findIndex((s) => s.slug === d.slug);
  const prev = idx > 0 ? siblings[idx - 1] : null;
  const next = idx >= 0 && idx < siblings.length - 1 ? siblings[idx + 1] : null;

  const facts: [string, React.ReactNode][] = (
    [
      ["Category", <Link key="c" className="link-line" href={`/${libPath}/${d.category.slug}`}>{d.category.name}</Link>],
      ["Event", d.eventName],
      ["Event type", d.eventType],
      ["Style", d.style],
      ["Theme", d.theme],
      ["Setting", d.setting ? SETTING_LABEL[d.setting] : null],
      ["Year", d.year],
      ["Production", d.productionType],
      ["Added", d.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })],
    ] as [string, React.ReactNode][]
  ).filter(([, v]) => v !== null && v !== undefined && v !== "");

  return (
    <article className="pt-28 md:pt-32">
      {d.status !== "PUBLISHED" && (
        <p className="mx-auto mb-4 max-w-[1600px] px-6 md:px-10"><span className="eyebrow bg-oxblood px-3 py-1.5 text-[10px] text-ivory">{d.status === "DRAFT" ? "Draft · visible to the team only" : "Archived · visible to the team only"}</span></p>
      )}
      <div className="mx-auto grid max-w-[1600px] gap-10 px-6 md:grid-cols-12 md:px-10">
        <div className="md:col-span-8">
          {gallery.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 md:gap-4">
              <ViewerGrid
                items={items}
                tiles={gallery.map((m, i) => ({
                  index: i,
                  className: i === 0 || (gallery.length % 2 === 0 && i === gallery.length - 1 && i > 1) ? "col-span-2" : "col-span-1",
                  node: m.kind === "VIDEO" ? (
                    <div className="relative">
                      <MediaImg media={m} alt={d.title} priority={i === 0} />
                      <span className="eyebrow absolute bottom-3 left-3 bg-ink/70 px-2 py-1 text-[10px] text-ivory">▶ Video</span>
                    </div>
                  ) : (
                    <MediaImg media={m} alt={`${d.title}, image ${i + 1}`} priority={i === 0} sizes={i === 0 ? "(min-width:768px) 66vw, 100vw" : "(min-width:768px) 33vw, 50vw"} />
                  ),
                }))}
              />
            </div>
          ) : (
            <div className="grid aspect-[4/3] place-items-center bg-sand text-taupe">No images yet</div>
          )}
          {before && after && (
            <section className="mt-16" aria-labelledby="ba-h">
              <h2 id="ba-h" className="eyebrow mb-4 text-oxblood">Before &amp; after</h2>
              <BeforeAfter before={pickVariant(before, "lg")} after={pickVariant(after, "lg")} alt={d.title} />
            </section>
          )}
        </div>

        <aside className="md:col-span-4">
          <div className="md:sticky md:top-28">
            <nav aria-label="Breadcrumb" className="eyebrow flex flex-wrap gap-2 text-[10px] text-taupe">
              <Link href={`/${libPath}`} className="link-line">{LIBRARY_META[d.library].short}</Link><span aria-hidden>/</span>
              <Link href={`/${libPath}/${d.category.slug}`} className="link-line">{d.category.name}</Link>
            </nav>
            <h1 className="display mt-5 text-5xl md:text-6xl">{d.title}</h1>
            {d.description && <p className="mt-6 whitespace-pre-line text-[15px] leading-relaxed text-taupe">{d.description}</p>}

            {d.palette.length > 0 && (
              <div className="mt-8">
                <p className="label">Colour palette</p>
                <ul className="mt-2 flex flex-wrap gap-3">
                  {d.palette.map((h) => (
                    <li key={h} className="text-center">
                      <span className="block h-12 w-12 border border-ink/10" style={{ background: h }} />
                      <span className="mt-1 block font-mono text-[10px] uppercase text-taupe">{h}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <dl className="mt-8 divide-y divide-line border-y border-line text-sm">
              {facts.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-6 py-3"><dt className="text-taupe">{k}</dt><dd className="text-right">{v}</dd></div>
              ))}
            </dl>

            {d.materials && (
              <div className="mt-8"><p className="label">Materials</p><p className="whitespace-pre-line text-sm leading-relaxed">{d.materials}</p></div>
            )}

            {d.tags.length > 0 && (
              <ul className="mt-8 flex flex-wrap gap-2" aria-label="Tags">
                {d.tags.map((t) => (
                  <li key={t}><Link href={`/search?tag=${encodeURIComponent(t)}`} className="inline-block border border-line px-3 py-1.5 text-xs text-taupe transition-colors hover:border-ink hover:text-ink">{t}</Link></li>
                ))}
              </ul>
            )}

            {staff && (
              <section className="mt-10 border border-oxblood/30 bg-paper p-5" aria-labelledby="prod-h">
                <h2 id="prod-h" className="eyebrow text-[10px] text-oxblood">Production details · team only</h2>
                <dl className="mt-4 space-y-4 text-sm">
                  <div><dt className="text-taupe">Dimensions</dt><dd className="mt-1 whitespace-pre-line">{d.dimensions || "Not recorded"}</dd></div>
                  <div><dt className="text-taupe">Production notes</dt><dd className="mt-1 whitespace-pre-line">{d.productionNotes || "Not recorded"}</dd></div>
                  {d.notes && <div><dt className="text-taupe">Internal notes</dt><dd className="mt-1 whitespace-pre-line">{d.notes}</dd></div>}
                </dl>
              </section>
            )}

            <div className="mt-8 flex flex-wrap gap-3">
              {items.length > 0 && <ViewerTrigger items={items} className="btn-light" label="View full screen" />}
              {can(user?.role, "design.edit") && (
                <Link href={`/admin/designs/${d.id}`} className="btn-dark"><Pencil className="h-4 w-4" strokeWidth={1.4} /> Edit design</Link>
              )}
            </div>
            {d.collections.length > 0 && (
              <p className="mt-6 text-sm text-taupe">In {d.collections.filter((c) => c.collection.isPublic).map((c, i) => (
                <span key={c.collectionId}>{i > 0 && ", "}<Link className="link-line text-ink" href={`/collections/${c.collection.slug}`}>{c.collection.name}</Link></span>
              ))}</p>
            )}
          </div>
        </aside>
      </div>

      {staff && refs.length > 0 && (
        <section className="mx-auto mt-20 max-w-[1600px] px-6 md:px-10" aria-labelledby="ref-h">
          <h2 id="ref-h" className="eyebrow mb-5 text-oxblood">Reference images · team only</h2>
          <div className="grid grid-cols-3 gap-3 md:grid-cols-6">
            {refs.map((m) => <MediaImg key={m.id} media={m} alt="Reference" className="aspect-square object-cover" />)}
          </div>
        </section>
      )}

      <nav aria-label="More in this category" className="mx-auto mt-24 grid max-w-[1600px] grid-cols-2 border-y border-line px-6 md:px-10">
        <div className="py-8">{prev && <Link href={`/design/${prev.slug}`} className="group block"><span className="eyebrow text-[10px] text-taupe">← Previous</span><span className="mt-2 block font-display text-2xl group-hover:text-oxblood md:text-3xl">{prev.title}</span></Link>}</div>
        <div className="border-l border-line py-8 pl-6 text-right">{next && <Link href={`/design/${next.slug}`} className="group block"><span className="eyebrow text-[10px] text-taupe">Next →</span><span className="mt-2 block font-display text-2xl group-hover:text-oxblood md:text-3xl">{next.title}</span></Link>}</div>
      </nav>

      {related.length > 0 && (
        <section className="mx-auto max-w-[1600px] px-6 py-20 md:px-10" aria-labelledby="rel-h">
          <div className="mb-8 flex items-end justify-between">
            <h2 id="rel-h" className="display text-4xl md:text-5xl">More {d.category.name}</h2>
            <Link className="eyebrow link-line" href={`/${libPath}/${d.category.slug}`}>View all</Link>
          </div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {related.map((r) => <DesignCard key={r.id} d={r} aspect="aspect-[3/4]" showCategory={false} sizes="25vw" />)}
          </div>
        </section>
      )}
    </article>
  );
}
