import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { LIBRARY_META, libraryFromPath } from "@/lib/catalog";
import { publicCategories } from "@/lib/queries";
import { MediaImg } from "@/components/media-img";
import { Reveal } from "@/components/reveal";
import { pickVariant } from "@/lib/media-url";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ library: string }> }): Promise<Metadata> {
  const lib = libraryFromPath((await params).library);
  return lib ? { title: LIBRARY_META[lib].name, description: LIBRARY_META[lib].intro } : {};
}

const PATTERN = ["md:col-span-7", "md:col-span-5", "md:col-span-4", "md:col-span-4", "md:col-span-4", "md:col-span-5", "md:col-span-7"];
const ASPECT = ["aspect-[16/11]", "aspect-[4/5]", "aspect-[3/4]", "aspect-[3/4]", "aspect-[3/4]", "aspect-[4/5]", "aspect-[16/11]"];

export default async function LibraryPage({ params }: { params: Promise<{ library: string }> }) {
  const { library: libPath } = await params;
  const lib = libraryFromPath(libPath);
  if (!lib) notFound();
  const meta = LIBRARY_META[lib];
  const cats = await publicCategories(lib);
  const total = cats.reduce((s, c) => s + c.count, 0);
  const hero = await db.design.findFirst({ where: { library: lib, status: "PUBLISHED", isFeatured: true, coverId: { not: null } }, include: { cover: true }, orderBy: { sortOrder: "desc" } });
  const corporate = lib === "CORPORATE";

  return (
    <>
      <section className={`grain relative flex min-h-[78svh] items-end overflow-hidden ${corporate ? "bg-charcoal" : "bg-ink"} text-ivory`}>
        {hero?.cover ? (
          <img src={pickVariant(hero.cover, "lg")} alt="" className="absolute inset-0 h-full w-full animate-kenburns object-cover opacity-70" />
        ) : (
          <div aria-hidden className="absolute inset-0 opacity-[0.14]" style={{ backgroundImage: "linear-gradient(var(--color-ivory) 1px, transparent 1px), linear-gradient(90deg, var(--color-ivory) 1px, transparent 1px)", backgroundSize: "96px 96px" }} />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/20 to-ink/40" />
        <div className="relative mx-auto w-full max-w-[1600px] px-6 pb-16 pt-40 md:px-10">
          <p className="eyebrow animate-rise text-ivory/70">{meta.short}</p>
          <h1 className={`display mt-5 max-w-5xl animate-rise text-[clamp(3rem,8vw,8rem)] [animation-delay:150ms] ${corporate ? "font-normal uppercase tracking-[0.02em]" : ""}`}>
            {corporate ? "Corporate Archive" : <>The Wedding <em>Archive</em></>}
          </h1>
          <div className="mt-8 flex animate-rise flex-col gap-8 [animation-delay:300ms] md:flex-row md:items-end md:justify-between">
            <p className="max-w-xl text-[15px] leading-relaxed text-ivory/80">{meta.intro}</p>
            <div className="flex gap-10 text-sm">
              <div><p className="font-display text-4xl">{total}</p><p className="eyebrow text-[10px] text-ivory/60">Designs</p></div>
              <div><p className="font-display text-4xl">{cats.length}</p><p className="eyebrow text-[10px] text-ivory/60">Categories</p></div>
            </div>
          </div>
          <div className="mt-10 flex flex-wrap gap-3">
            <Link href={`/${libPath}/all`} className="btn border border-ivory/60 hover:bg-ivory hover:text-ink">Browse all designs</Link>
            <Link href={`/${libPath}/all?view=slideshow`} className="btn text-ivory/90 hover:bg-ivory/10">Play slideshow</Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1600px] px-6 py-20 md:px-10 md:py-28" aria-label="Categories">
        <div className="grid grid-cols-1 gap-x-6 gap-y-14 sm:grid-cols-2 md:grid-cols-12">
          {cats.map((c, i) => {
            const p = i % PATTERN.length;
            return (
              <Reveal key={c.id} className={`${PATTERN[p]} sm:col-span-1`} delay={(i % 3) * 80}>
                <Link href={`/${libPath}/${c.slug}`} className="group block">
                  <div className={`img-zoom relative overflow-hidden ${ASPECT[p]} ${c.coverMedia ? "bg-sand" : corporate ? "bg-charcoal" : "bg-sand"}`}>
                    {c.coverMedia ? (
                      <MediaImg media={c.coverMedia} alt={c.name} fill sizes="(min-width:768px) 50vw, 100vw" />
                    ) : (
                      <div className={`absolute inset-0 flex flex-col justify-between p-6 ${corporate ? "text-ivory/80" : "text-taupe"}`}>
                        <span aria-hidden className="block h-px w-16 bg-current opacity-50" />
                        <span className="text-sm">Awaiting the first design. The team can add it from the admin.</span>
                      </div>
                    )}
                    <span className="absolute right-4 top-4 bg-ivory/90 px-2 py-0.5 text-[11px] tabular-nums text-ink">{c.count}</span>
                  </div>
                  <div className="mt-4 flex items-baseline gap-4">
                    <span className="font-display text-base italic text-oxblood">{String(i + 1).padStart(2, "0")}</span>
                    <div>
                      <h2 className={`font-display text-3xl leading-tight transition-colors group-hover:text-oxblood ${corporate ? "uppercase tracking-wide text-2xl" : ""}`}>{c.name}</h2>
                      {c.description && <p className="mt-1.5 max-w-md text-sm text-taupe">{c.description}</p>}
                    </div>
                  </div>
                </Link>
              </Reveal>
            );
          })}
        </div>
      </section>
    </>
  );
}
