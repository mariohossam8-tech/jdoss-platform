import type { Library, Prisma } from "@prisma/client";
import { db } from "./db";

export const cardInclude = {
  cover: true,
  category: { select: { name: true, slug: true, library: true } },
  _count: { select: { media: true } },
} satisfies Prisma.DesignInclude;

export type DesignCardData = Prisma.DesignGetPayload<{ include: typeof cardInclude }>;

export type DesignFilters = {
  q?: string;
  color?: string;
  style?: string;
  theme?: string;
  eventType?: string;
  setting?: string;
  year?: string;
  productionType?: string;
  tag?: string;
};

export function filterWhere(f: DesignFilters): Prisma.DesignWhereInput {
  const and: Prisma.DesignWhereInput[] = [];
  if (f.q) {
    const q = f.q.trim();
    and.push({
      OR: [
        { title: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { eventName: { contains: q, mode: "insensitive" } },
        { materials: { contains: q, mode: "insensitive" } },
        { style: { contains: q, mode: "insensitive" } },
        { theme: { contains: q, mode: "insensitive" } },
        { category: { name: { contains: q, mode: "insensitive" } } },
        { tags: { has: q.toLowerCase() } },
      ],
    });
  }
  if (f.color) and.push({ colorFamilies: { has: f.color } });
  if (f.style) and.push({ style: f.style });
  if (f.theme) and.push({ theme: f.theme });
  if (f.eventType) and.push({ eventType: f.eventType });
  if (f.setting && ["INDOOR", "OUTDOOR", "BOTH"].includes(f.setting)) and.push({ setting: f.setting as "INDOOR" });
  if (f.year && /^\d{4}$/.test(f.year)) and.push({ year: Number(f.year) });
  if (f.productionType) and.push({ productionType: f.productionType });
  if (f.tag) and.push({ tags: { has: f.tag } });
  return and.length ? { AND: and } : {};
}

export async function publicCategories(library: Library) {
  const cats = await db.category.findMany({
    where: { library },
    orderBy: { sortOrder: "asc" },
    include: { _count: { select: { designs: { where: { status: "PUBLISHED" } } } } },
  });
  // Cover = first featured or first published design of each category
  const covers = await Promise.all(
    cats.map((c) =>
      db.design.findFirst({
        where: { categoryId: c.id, status: "PUBLISHED", coverId: { not: null } },
        orderBy: [{ isFeatured: "desc" }, { isFavorite: "desc" }, { sortOrder: "asc" }],
        include: { cover: true },
      }),
    ),
  );
  return cats.map((c, i) => ({ ...c, coverMedia: covers[i]?.cover ?? null, count: c._count.designs }));
}

/** Distinct values per filter field, for a scope. */
export async function facetValues(where: Prisma.DesignWhereInput) {
  const rows = await db.design.findMany({
    where,
    select: { style: true, theme: true, eventType: true, setting: true, year: true, productionType: true, colorFamilies: true, tags: true },
  });
  const uniq = <T,>(a: (T | null)[]) => [...new Set(a.filter((x): x is T => x !== null && x !== ""))].sort();
  const tagCounts = new Map<string, number>();
  rows.forEach((r) => r.tags.forEach((t) => tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1)));
  return {
    style: uniq(rows.map((r) => r.style)),
    theme: uniq(rows.map((r) => r.theme)),
    eventType: uniq(rows.map((r) => r.eventType)),
    setting: uniq(rows.map((r) => r.setting)),
    year: uniq(rows.map((r) => (r.year ? String(r.year) : null))).reverse(),
    productionType: uniq(rows.map((r) => r.productionType)),
    color: uniq(rows.flatMap((r) => r.colorFamilies)),
    tags: [...tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24).map(([t]) => t),
  };
}
