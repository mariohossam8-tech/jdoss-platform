import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { PageHead } from "@/components/admin-ui";
import { DesignForm } from "../form";
import { createDesign } from "../../../actions";
import { suggestions } from "../suggestions";

export default async function NewDesign({ searchParams }: { searchParams: Promise<{ library?: string; category?: string }> }) {
  await requireUser("design.edit");
  const sp = await searchParams;
  const categories = await db.category.findMany({ orderBy: [{ library: "desc" }, { sortOrder: "asc" }], select: { id: true, name: true, library: true } });
  const first = categories.find((c) => c.library === (sp.library === "CORPORATE" ? "CORPORATE" : "WEDDING"));
  return (
    <>
      <PageHead title="New design" eyebrow="Library"><Link href="/admin/designs" className="btn-ghost">Cancel</Link></PageHead>
      <div className="max-w-4xl p-6 md:p-8">
        <p className="mb-8 text-sm text-taupe">Start with the essentials. You’ll add photos and videos on the next screen.</p>
        <DesignForm action={createDesign} values={{ categoryId: sp.category ?? first?.id, status: "DRAFT" }} categories={categories} suggestions={await suggestions()} submitLabel="Create and add photos" />
      </div>
    </>
  );
}
