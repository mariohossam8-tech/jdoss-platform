import Link from "next/link";
import { db } from "@/lib/db";
import { cardInclude, publicCategories } from "@/lib/queries";
import { pickVariant } from "@/lib/media-url";
import { HeroSlideshow } from "@/components/hero-slideshow";
import { DesignCard } from "@/components/design-card";
import { MediaImg } from "@/components/media-img";
import { Reveal } from "@/components/reveal";
import { InquiryForm } from "@/components/inquiry-form";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [featured, latest, weddingCats, corporateCats, collections, counts] = await Promise.all([
    db.design.findMany({ where: { status: "PUBLISHED", isFeatured: true, coverId: { not: null } }, include: cardInclude, orderBy: [{ sortOrder: "asc" }], take: 12 }),
    db.design.findMany({ where: { status: "PUBLISHED", coverId: { not: null } }, include: cardInclude, orderBy: { createdAt: "desc" }, take: 10 }),
    publicCategories("WEDDING"),
    publicCategories("CORPORATE"),
    db.collection.findMany({ where: { isPublic: true }, include: { items: { take: 4, orderBy: { sortOrder: "asc" }, include: { design: { include: { cover: true } } } }, _count: { select: { items: true } } }, orderBy: { createdAt: "asc" }, take: 3 }),
    db.design.groupBy({ by: ["library"], where: { status: "PUBLISHED" }, _count: true }),
  ]);
  const slides = featured.slice(0, 5).map((d) => {
    const v = (d.cover!.variants ?? {}) as Record<string, string>;
    return {
      src: pickVariant(d.cover!, "lg"),
      srcSet: [v.md && `${pickVariant(d.cover!, "md")} 1280w`, v.lg && `${pickVariant(d.cover!, "lg")} 2400w`].filter(Boolean).join(", ") || undefined,
      title: d.title, category: d.category.name, href: `/design/${d.slug}`, blur: d.cover!.blurData,
    };
  });
  const feat = featured.slice(0, 6);
  const cats = [...weddingCats.filter((c) => c.coverMedia).map((c) => ({ ...c, lib: "weddings" })), ...corporateCats.filter((c) => c.coverMedia).map((c) => ({ ...c, lib: "corporate" }))];
  const total = counts.reduce((s, c) => s + c._count, 0);

  return (
    <>
      <HeroSlideshow slides={slides} />

      {/* Manifesto */}
      <section className="mx-auto grid max-w-[1600px] gap-10 px-6 py-24 md:grid-cols-12 md:px-10 md:py-36">
        <Reveal className="md:col-span-3">
          <p className="eyebrow text-oxblood">The studio</p>
          <p className="mt-4 text-sm text-taupe">{total} designs in the archive</p>
        </Reveal>
        <Reveal className="md:col-span-9" delay={120}>
          <p className="display text-[clamp(2rem,4.2vw,4.25rem)] leading-[1.08]">
            We treat every event as a piece of architecture: <em>a sequence of rooms, light and material</em> that guests walk through once, and remember for years.
          </p>
          <div className="mt-12 grid gap-8 text-[15px] leading-relaxed text-taupe sm:grid-cols-2 md:max-w-3xl">
            <p>From the first sketch to the final cue, design and production sit under one roof. Our designers draw it, our workshop builds it, and our crew installs it.</p>
            <p>This platform is our working archive. Every backdrop, entrance and tablescape we have created lives here, ready to inspire the next one.</p>
          </div>
        </Reveal>
      </section>

      {/* Featured work: asymmetric editorial grid */}
      {feat.length > 0 && (
        <section className="mx-auto max-w-[1600px] px-6 md:px-10" aria-labelledby="featured-h">
          <div className="mb-10 flex items-end justify-between gap-6 border-b border-line pb-6">
            <h2 id="featured-h" className="display text-5xl md:text-7xl">Selected Work</h2>
            <Link href="/portfolio" className="eyebrow link-line shrink-0">View portfolio</Link>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:gap-6">
            {feat.map((d, i) => {
              const layout = [
                "md:col-span-7 md:row-span-2 md:self-start",
                "md:col-span-5",
                "md:col-span-5",
                "md:col-span-4 md:mt-16",
                "md:col-span-4",
                "md:col-span-4 md:-mt-10",
              ][i];
              const aspect = ["aspect-[4/5]", "aspect-[4/3]", "aspect-[4/3]", "aspect-[3/4]", "aspect-[3/4]", "aspect-[3/4]"][i];
              return (
                <Reveal key={d.id} className={layout} delay={(i % 3) * 90}>
                  <DesignCard d={d} aspect={aspect} sizes={i === 0 ? "(min-width:768px) 58vw, 100vw" : "(min-width:768px) 40vw, 100vw"} />
                  <div className="mt-3 flex items-baseline justify-between gap-4">
                    <p className="font-display text-xl">{d.title}</p>
                    <p className="eyebrow shrink-0 text-[10px] text-taupe">{d.category.name}</p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </section>
      )}

      {/* Categories strip */}
      <section className="mt-28 overflow-hidden bg-paper py-20 md:mt-40 md:py-28" aria-labelledby="cats-h">
        <div className="mx-auto mb-10 flex max-w-[1600px] flex-col justify-between gap-4 px-6 md:flex-row md:items-end md:px-10">
          <div>
            <p className="eyebrow text-oxblood">The archive</p>
            <h2 id="cats-h" className="display mt-3 text-5xl md:text-7xl">Design Categories</h2>
          </div>
          <p className="max-w-md text-[15px] leading-relaxed text-taupe">Each category is its own gallery. Scroll across, or step into the full libraries for filters, slideshows and immersive views.</p>
        </div>
        <ul className="no-scrollbar flex snap-x snap-mandatory gap-5 overflow-x-auto px-6 pb-4 md:px-10" aria-label="Categories">
          {cats.map((c, i) => (
            <li key={c.id} className="w-[72vw] shrink-0 snap-start sm:w-[42vw] lg:w-[26vw]">
              <Link href={`/${c.lib}/${c.slug}`} className="group block">
                <div className="img-zoom relative aspect-[3/4] overflow-hidden bg-sand">
                  <MediaImg media={c.coverMedia} alt={c.name} fill sizes="(min-width:1024px) 26vw, 72vw" />
                  <span className="absolute left-4 top-4 font-display text-lg italic text-ivory drop-shadow">{String(i + 1).padStart(2, "0")}</span>
                </div>
                <div className="mt-4 flex items-baseline justify-between gap-4">
                  <p className="font-display text-2xl leading-tight">{c.name}</p>
                  <p className="text-xs text-taupe">{c.count}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* Capabilities */}
      <section className="mx-auto max-w-[1600px] px-6 py-28 md:px-10 md:py-40" aria-labelledby="cap-h">
        <div className="grid gap-16 md:grid-cols-12">
          <Reveal className="md:col-span-5">
            <p className="eyebrow text-oxblood">Capabilities</p>
            <h2 id="cap-h" className="display mt-3 text-5xl md:text-7xl">Design, built.</h2>
            <p className="mt-6 max-w-md text-[15px] leading-relaxed text-taupe">One studio from concept to strike: creative direction, technical drawing, fabrication, florals, lighting and show-calling.</p>
            <Link href="/services" className="btn-light mt-10">Our services</Link>
          </Reveal>
          <div className="grid gap-x-10 gap-y-14 sm:grid-cols-2 md:col-span-7">
            {[
              ["Creative Direction", "Concepts, moodboards and colour stories developed with you, then refined into a complete design language for the day."],
              ["Spatial & Set Design", "Backdrops, stages, entrances and ceilings drawn to scale, with materials specified for how they photograph and how they last."],
              ["Production & Fabrication", "Our own workshop builds, finishes and installs, so what you approve on paper is exactly what stands in the room."],
              ["Floral & Lighting", "Floral architecture and lighting design treated as one discipline: colour, texture and atmosphere, cue by cue."],
            ].map(([t, d], i) => (
              <Reveal key={t} delay={i * 80}>
                <p className="font-display text-sm italic text-oxblood">{String(i + 1).padStart(2, "0")}</p>
                <h3 className="mt-2 font-display text-3xl">{t}</h3>
                <p className="mt-3 text-[15px] leading-relaxed text-taupe">{d}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Latest inspirations: masonry */}
      <section className="mx-auto max-w-[1600px] px-6 md:px-10" aria-labelledby="latest-h">
        <div className="mb-10 flex items-end justify-between gap-6 border-b border-line pb-6">
          <h2 id="latest-h" className="display text-5xl md:text-7xl">Latest Inspirations</h2>
          <Link href="/search" className="eyebrow link-line shrink-0">Browse everything</Link>
        </div>
        <div className="columns-2 gap-4 md:columns-3 md:gap-6 xl:columns-4">
          {latest.map((d, i) => (
            <Reveal key={d.id} className="mb-4 break-inside-avoid md:mb-6" delay={(i % 4) * 70}>
              <DesignCard d={d} sizes="(min-width:1280px) 25vw, (min-width:768px) 33vw, 50vw" />
            </Reveal>
          ))}
        </div>
      </section>

      {/* AI Studio preview */}
      <section className="grain relative mt-28 overflow-hidden bg-burgundy text-ivory md:mt-40" aria-labelledby="ai-h">
        <div className="mx-auto grid max-w-[1600px] gap-14 px-6 py-24 md:grid-cols-12 md:px-10 md:py-32">
          <div className="md:col-span-5">
            <p className="eyebrow text-ivory/60">AI Creative Studio</p>
            <h2 id="ai-h" className="display mt-4 text-5xl md:text-7xl">Tools that respect the design.</h2>
            <p className="mt-6 max-w-md text-[15px] leading-relaxed text-ivory/75">
              Our studio tools use AI to find, extract and visualise, never to invent. Real frames from real events. Real installations in new colours. Real references turned into concepts.
            </p>
            <Link href="/studio" className="btn mt-10 border border-ivory/60 hover:bg-ivory hover:text-burgundy">Enter the studio</Link>
          </div>
          <ol className="divide-y divide-ivory/15 border-y border-ivory/15 md:col-span-7">
            {[
              ["Video to Photography", "Upload an event film. We pull the sharpest, most complete frames of every installation and sort them by area."],
              ["Colour Transformation", "Select one element of a design and see it in olive, terracotta or any HEX, with texture and light untouched."],
              ["Moodboard & Concept", "Drop in references. The studio reads palette, materials and mood, then drafts a structured concept."],
              ["Similar Design Finder", "Show us a photograph and we surface the closest designs from our own archive."],
            ].map(([t, d], i) => (
              <li key={t} className="grid grid-cols-[3rem_1fr] gap-4 py-7">
                <span className="font-display text-lg italic text-ivory/50">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <h3 className="font-display text-3xl">{t}</h3>
                  <p className="mt-2 max-w-lg text-sm leading-relaxed text-ivory/70">{d}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Collections / portfolio */}
      {collections.length > 0 && (
        <section className="mx-auto max-w-[1600px] px-6 py-28 md:px-10 md:py-40" aria-labelledby="col-h">
          <div className="mb-12 flex items-end justify-between gap-6">
            <div>
              <p className="eyebrow text-oxblood">Portfolio</p>
              <h2 id="col-h" className="display mt-3 text-5xl md:text-7xl">Collections</h2>
            </div>
            <Link href="/portfolio" className="eyebrow link-line shrink-0">All collections</Link>
          </div>
          <div className="grid gap-12 md:grid-cols-3 md:gap-8">
            {collections.map((c, ci) => (
              <Reveal key={c.id} delay={ci * 100}>
                <Link href={`/collections/${c.slug}`} className="group block">
                  <div className="grid grid-cols-2 gap-2">
                    {c.items.slice(0, 4).map((it, j) => (
                      <div key={it.designId} className={`img-zoom relative overflow-hidden bg-sand ${j === 0 ? "col-span-2 aspect-[16/10]" : "aspect-square"} ${j === 3 ? "hidden" : ""}`}>
                        <MediaImg media={it.design.cover} alt={it.design.title} fill sizes="(min-width:768px) 30vw, 100vw" />
                      </div>
                    ))}
                  </div>
                  <div className="mt-5 flex items-baseline justify-between">
                    <h3 className="font-display text-3xl">{c.name}</h3>
                    <span className="text-xs text-taupe">{c._count.items} designs</span>
                  </div>
                  {c.description && <p className="mt-2 line-clamp-2 text-sm text-taupe">{c.description}</p>}
                </Link>
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {/* Inquiry */}
      <section id="inquire" className="border-t border-line bg-paper" aria-labelledby="inq-h">
        <div className="mx-auto grid max-w-[1600px] gap-14 px-6 py-24 md:grid-cols-12 md:px-10 md:py-32">
          <div className="md:col-span-5">
            <p className="eyebrow text-oxblood">Inquire</p>
            <h2 id="inq-h" className="display mt-3 text-5xl md:text-7xl">Let’s design yours.</h2>
            <p className="mt-6 max-w-md text-[15px] leading-relaxed text-taupe">Share a few details and a member of our design team will be in touch to arrange a first conversation at the studio or online.</p>
          </div>
          <div className="md:col-span-7"><InquiryForm /></div>
        </div>
      </section>
    </>
  );
}
