import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { MediaImg } from "@/components/media-img";
import { Reveal } from "@/components/reveal";

export const metadata: Metadata = { title: "Our Services" };
export const dynamic = "force-dynamic";

const SERVICES = [
  { t: "Wedding Design & Planning", cat: "backdrops", d: "Full planning and creative direction for weddings and celebrations: concept, colour story, venue transformation, guest journey and the timeline that holds it all together.", list: ["Concept & moodboards", "Venue design & layout", "Ceremony & reception styling", "Supplier & timeline management"] },
  { t: "Corporate Events & Experiences", cat: "guest-entrances", d: "Conferences, launches, galas and brand activations designed as spatial experiences, with stage design, screen content surfaces and audience flow considered from the start.", list: ["Stage & set design", "Brand activations", "Product launches", "Gala & awards dinners"] },
  { t: "Production & Fabrication", cat: "surroundings-and-venue-installations", d: "Our workshop builds what our designers draw: structures, drapery, printed floors, custom furniture and sculptural installations, all installed by our own crew.", list: ["Technical drawings", "Carpentry, metal & fabric", "Printing & branding", "Installation & strike"] },
  { t: "Floral & Lighting Design", cat: "ceiling-installations", d: "Floral architecture and lighting treated as one discipline, so colour, texture and atmosphere change with intent through the evening.", list: ["Floral installations", "Centrepieces", "Ambient & architectural lighting", "Show cues"] },
];

export default async function Services() {
  const covers = await Promise.all(
    SERVICES.map((s) => db.design.findFirst({ where: { category: { slug: s.cat }, status: "PUBLISHED", coverId: { not: null } }, orderBy: [{ isFeatured: "desc" }, { sortOrder: "desc" }], include: { cover: true } })),
  );
  return (
    <>
      <section className="grain relative bg-burgundy text-ivory">
        <div className="mx-auto max-w-[1600px] px-6 pb-20 pt-40 md:px-10 md:pb-28 md:pt-48">
          <p className="eyebrow animate-rise text-ivory/60">Our Services</p>
          <h1 className="display mt-5 max-w-5xl animate-rise text-[clamp(3rem,8vw,8rem)] [animation-delay:150ms]">One studio, <em>from sketch to strike.</em></h1>
          <p className="mt-8 max-w-xl animate-rise text-[15px] leading-relaxed text-ivory/80 [animation-delay:300ms]">Design and production under one roof means the idea you fall in love with is the one that gets built, at the scale, finish and light it was imagined in.</p>
        </div>
      </section>
      <div className="mx-auto max-w-[1600px] px-6 md:px-10">
        {SERVICES.map((s, i) => (
          <Reveal key={s.t} as="section" className="grid gap-10 border-b border-line py-20 md:grid-cols-12 md:gap-12 md:py-28">
            <div className={`md:col-span-6 ${i % 2 ? "md:order-2" : ""}`}>
              <div className="img-zoom relative aspect-[4/3] overflow-hidden bg-sand">
                <MediaImg media={covers[i]?.cover} alt={s.t} fill sizes="(min-width:768px) 50vw, 100vw" />
              </div>
            </div>
            <div className="flex flex-col justify-center md:col-span-5 md:col-start-8">
              <p className="font-display text-lg italic text-oxblood">{String(i + 1).padStart(2, "0")}</p>
              <h2 className="display mt-2 text-5xl md:text-6xl">{s.t}</h2>
              <p className="mt-6 text-[15px] leading-relaxed text-taupe">{s.d}</p>
              <ul className="mt-8 grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                {s.list.map((l) => <li key={l} className="border-t border-line pt-3">{l}</li>)}
              </ul>
            </div>
          </Reveal>
        ))}
      </div>
      <section className="mx-auto max-w-[1600px] px-6 py-28 text-center md:px-10">
        <h2 className="display text-5xl md:text-7xl">Have a date in mind?</h2>
        <Link href="/contact" className="btn-dark mt-10">Start an inquiry</Link>
      </section>
    </>
  );
}
