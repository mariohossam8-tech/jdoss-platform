import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { pickVariant } from "@/lib/media-url";
import { PageHead, Card } from "@/components/admin-ui";
import { NewCollection } from "../new-collection";
import { CollectionItems } from "./items";
import { deleteCollection } from "../../../actions";

export default async function CollectionEdit({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const c = await db.collection.findUnique({ where: { id: (await params).id }, include: { items: { orderBy: { sortOrder: "asc" }, include: { design: { include: { cover: true, category: true } } } } } });
  if (!c) notFound();
  const manage = can(user.role, "collection.manage");
  return (
    <>
      <PageHead title={c.name} eyebrow={`Collection · ${c.items.length} designs`}>
        {c.isPublic && <Link href={`/collections/${c.slug}`} target="_blank" className="btn-ghost">View on site</Link>}
      </PageHead>
      <div className="grid gap-6 p-6 md:p-10 xl:grid-cols-[1fr_340px]">
        <Card title="Designs · drag or use arrows to reorder">
          <CollectionItems id={c.id} canEdit={manage} items={c.items.map((it) => ({ id: it.designId, title: it.design.title, category: it.design.category.name, thumb: it.design.cover ? pickVariant(it.design.cover, "sm") : null }))} />
        </Card>
        {manage && (
          <div className="space-y-6">
            <Card title="Details"><NewCollection id={c.id} values={c} /></Card>
            <Card title="Delete"><form action={deleteCollection.bind(null, c.id)}><p className="mb-3 text-sm text-taupe">Designs stay in the library.</p><button className="btn-danger w-full">Delete collection</button></form></Card>
          </div>
        )}
      </div>
    </>
  );
}
