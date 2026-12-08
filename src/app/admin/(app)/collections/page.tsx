import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { pickVariant } from "@/lib/media-url";
import { PageHead, Card } from "@/components/admin-ui";
import { NewCollection } from "./new-collection";

export default async function Collections() {
  const user = await requireUser();
  const cols = await db.collection.findMany({ orderBy: { updatedAt: "desc" }, include: { _count: { select: { items: true } }, items: { take: 4, orderBy: { sortOrder: "asc" }, include: { design: { include: { cover: true } } } } } });
  return (
    <>
      <PageHead title="Collections" eyebrow="Curate & present" />
      <div className="grid gap-6 p-6 md:p-10 xl:grid-cols-[1fr_340px]">
        <ul className="grid gap-5 sm:grid-cols-2 2xl:grid-cols-3">
          {cols.map((c) => (
            <li key={c.id} className="border border-line bg-ivory">
              <Link href={`/admin/collections/${c.id}`} className="group block">
                <div className="grid aspect-[16/10] grid-cols-2 grid-rows-2 gap-0.5 overflow-hidden bg-sand">
                  {c.items.map((it, i) => <div key={it.designId} className={`overflow-hidden ${i === 0 ? "row-span-2" : ""}`}>{it.design.cover && <img src={pickVariant(it.design.cover, "sm")} alt="" className="h-full w-full object-cover" loading="lazy" />}</div>)}
                </div>
                <div className="p-4">
                  <p className="font-display text-2xl group-hover:text-oxblood">{c.name}</p>
                  <p className="mt-1 text-xs text-taupe">{c._count.items} designs · {c.isPublic ? "Public on website" : "Team only"}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
        {can(user.role, "collection.manage") && <Card title="New collection"><NewCollection /></Card>}
      </div>
    </>
  );
}
