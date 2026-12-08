import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { PageHead } from "@/components/admin-ui";
import { CategoryManager } from "./manager";

export default async function Categories() {
  await requireUser("category.manage");
  const cats = await db.category.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { designs: true } } } });
  const shape = (lib: string) => cats.filter((c) => c.library === lib).map((c) => ({ id: c.id, name: c.name, description: c.description ?? "", count: c._count.designs, slug: c.slug }));
  return (
    <>
      <PageHead title="Categories" eyebrow="Library structure" />
      <div className="grid gap-8 p-6 md:p-10 xl:grid-cols-2">
        <CategoryManager library="WEDDING" title="Wedding library" items={shape("WEDDING")} all={cats.map((c) => ({ id: c.id, name: c.name, library: c.library }))} />
        <CategoryManager library="CORPORATE" title="Corporate library" items={shape("CORPORATE")} all={cats.map((c) => ({ id: c.id, name: c.name, library: c.library }))} />
      </div>
    </>
  );
}
