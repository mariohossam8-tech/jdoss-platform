import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { cardInclude } from "@/lib/queries";
import { designsToItems } from "@/lib/viewer-items";
import { DesignCard } from "@/components/design-card";
import { ViewerTrigger } from "@/components/gallery-viewer";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const c = await db.collection.findUnique({ where: { slug: (await params).slug } });
  return c ? { title: c.name, description: c.description ?? undefined } : {};
}

export default async function CollectionPage({ params }: P) {
  const c = await db.collection.findUnique({
    where: { slug: (await params).slug },
    include: { items: { orderBy: { sortOrder: "asc" }, where: { design: { status: "PUBLISHED", coverId: { not: null } } }, include: { design: { include: cardInclude } } } },
  });
  if (!c || !c.isPublic) notFound();
  const designs = c.items.map((i) => i.design);
  return (
    <>
      <header className="mx-auto max-w-[1600px] px-6 pb-12 pt-32 md:px-10 md:pt-40">
        <p className="eyebrow text-oxblood">Collection · {designs.length} designs</p>
        <div className="mt-4 grid gap-8 md:grid-cols-12 md:items-end">
          <h1 className="display text-[clamp(3rem,7vw,7rem)] md:col-span-8">{c.name}</h1>
          <div className="md:col-span-4">
            {c.description && <p className="text-[15px] leading-relaxed text-taupe">{c.description}</p>}
            {designs.length > 0 && <ViewerTrigger items={designsToItems(designs)} className="btn-light mt-6" label="View as full-screen gallery" />}
          </div>
        </div>
      </header>
      <section className="mx-auto max-w-[1600px] px-6 pb-24 md:px-10">
        <div className="columns-2 gap-3 md:columns-3 md:gap-5 xl:columns-4">
          {designs.map((d) => <div key={d.id} className="mb-3 break-inside-avoid md:mb-5"><DesignCard d={d} sizes="(min-width:1280px) 25vw, 50vw" /></div>)}
        </div>
      </section>
    </>
  );
}
