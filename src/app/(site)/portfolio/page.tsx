import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { MediaImg } from "@/components/media-img";
import { Reveal } from "@/components/reveal";

export const metadata: Metadata = { title: "Portfolio" };
export const dynamic = "force-dynamic";

export default async function Portfolio() {
  const [collections, events] = await Promise.all([
    db.collection.findMany({ where: { isPublic: true }, include: { items: { take: 5, orderBy: { sortOrder: "asc" }, where: { design: { status: "PUBLISHED" } }, include: { design: { include: { cover: true } } } }, _count: { select: { items: true } } }, orderBy: { createdAt: "asc" } }),
    db.design.groupBy({ by: ["eventName"], where: { status: "PUBLISHED", eventName: { not: null } }, _count: true, _max: { year: true }, orderBy: { _max: { year: "desc" } } }),
  ]);
  const hero = collections[0]?.items[0]?.design.cover;
  return (
    <>
      <section className="grain relative flex min-h-[70svh] items-end overflow-hidden bg-ink text-ivory">
        {hero && <MediaImg media={hero} alt="" fill className="animate-kenburns opacity-60" sizes="100vw" priority />}
        <div className="absolute inset-0 bg-gradient-to-t from-ink/80 to-ink/20" />
        <div className="relative mx-auto w-full max-w-[1600px] px-6 pb-16 pt-40 md:px-10">
          <p className="eyebrow text-ivory/70">Projects &amp; Portfolio</p>
          <h1 className="display mt-5 text-[clamp(3rem,8vw,8rem)]">Portfolio</h1>
          <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-ivory/80">Complete events and curated collections, each gathering its backdrops, entrances, tablescapes and details in one place.</p>
        </div>
      </section>
      <section className="mx-auto max-w-[1600px] px-6 py-24 md:px-10">
        <h2 className="eyebrow mb-10 text-oxblood">Collections</h2>
        <div className="space-y-24">
          {collections.map((c, i) => (
            <Reveal key={c.id}>
              <Link href={`/collections/${c.slug}`} className="group grid gap-6 md:grid-cols-12 md:gap-8">
                <div className={`md:col-span-4 ${i % 2 ? "md:order-2" : ""}`}>
                  <p className="font-display text-lg italic text-oxblood">{String(i + 1).padStart(2, "0")}</p>
                  <h3 className="display mt-2 text-5xl transition-colors group-hover:text-oxblood md:text-6xl">{c.name}</h3>
                  {c.description && <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-taupe">{c.description}</p>}
                  <p className="eyebrow mt-6 text-[10px]">{c._count.items} designs · View collection →</p>
                </div>
                <div className="grid grid-cols-6 gap-2 md:col-span-8 md:gap-3">
                  {c.items.slice(0, 5).map((it, j) => (
                    <div key={it.designId} className={`img-zoom relative overflow-hidden bg-sand ${j === 0 ? "col-span-4 row-span-2 aspect-[4/5]" : j < 3 ? "col-span-2 aspect-square" : "col-span-3 aspect-[16/10]"}`}>
                      <MediaImg media={it.design.cover} alt={it.design.title} fill sizes="40vw" />
                    </div>
                  ))}
                </div>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>
      {events.length > 0 && (
        <section className="border-t border-line bg-paper">
          <div className="mx-auto max-w-[1600px] px-6 py-20 md:px-10">
            <h2 className="eyebrow mb-8 text-oxblood">Events in the archive</h2>
            <ul className="divide-y divide-line border-y border-line">
              {events.map((e) => (
                <li key={e.eventName}>
                  <Link href={`/search?q=${encodeURIComponent(e.eventName!)}`} className="group flex items-baseline justify-between gap-6 py-6">
                    <span className="font-display text-3xl transition-colors group-hover:text-oxblood md:text-4xl">{e.eventName}</span>
                    <span className="text-sm text-taupe">{e._max.year ?? ""} · {e._count} designs</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-sm text-taupe">Dedicated project pages, with venue, concept and full event photography, arrive in phase 4.</p>
          </div>
        </section>
      )}
    </>
  );
}
