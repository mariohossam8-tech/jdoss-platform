/* Seeds categories, team accounts and the “2027 Ideas” deck images. Safe to re-run. */
import fs from "fs";
import path from "path";
import { randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { db } from "../src/lib/db";
import { DEFAULT_CATEGORIES, colorFamily } from "../src/lib/catalog";
import { slugify } from "../src/lib/slug";
import { saveImage } from "../src/lib/media";

const SECTIONS: { name: string; category: string; pages: [number, number][]; tag: string; collection?: string }[] = [
  { name: "Guest Entrance", category: "guest-entrances", pages: [[44, 79]], tag: "entrance" },
  { name: "Backdrop", category: "backdrops", pages: [[81, 124]], tag: "backdrop" },
  { name: "Ceiling", category: "ceiling-installations", pages: [[127, 136]], tag: "ceiling" },
  { name: "Surroundings", category: "surroundings-and-venue-installations", pages: [[139, 204], [264, 273]], tag: "surroundings" },
  { name: "Table Setup", category: "table-setups", pages: [[39, 42], [206, 210]], tag: "setup" },
  { name: "Table Layout", category: "table-setups", pages: [[28, 38], [233, 237]], tag: "layout" },
  { name: "Table Accessories", category: "centerpieces", pages: [[212, 219]], tag: "accessories" },
  { name: "Floral", category: "floral-installations", pages: [[223, 231]], tag: "flowers" },
  { name: "Floor Print", category: "dance-floors", pages: [[240, 245]], tag: "floor print" },
  { name: "Dark Blue & Orange", category: "other-creative-installations", pages: [[247, 251]], tag: "dark blue + orange", collection: "Dark Blue + Orange" },
  { name: "Blue & Burgundy", category: "other-creative-installations", pages: [[254, 262]], tag: "blue + burgundy", collection: "Blue + Burgundy" },
];
const FEATURED = new Set([48, 52, 55, 82, 83, 84, 87, 90, 97, 109, 160, 247]);

async function main() {
  // Categories
  for (const lib of ["WEDDING", "CORPORATE"] as const) {
    let i = 0;
    for (const [name, description] of DEFAULT_CATEGORIES[lib]) {
      await db.category.upsert({
        where: { library_slug: { library: lib, slug: slugify(name) } },
        update: {},
        create: { library: lib, name, slug: slugify(name), description, sortOrder: i++ },
      });
    }
  }

  // Team accounts
  const creds: string[] = [];
  const team = [
    { email: "admin@jdoss.events", name: "JDOSS Admin", role: "SUPER_ADMIN" as const },
    { email: "creative@jdoss.events", name: "Creative Team", role: "CREATIVE" as const },
    { email: "production@jdoss.events", name: "Production Team", role: "PRODUCTION" as const },
    { email: "management@jdoss.events", name: "Management", role: "MANAGEMENT" as const },
  ];
  for (const t of team) {
    if (await db.user.findUnique({ where: { email: t.email } })) continue;
    const pw = process.env.SEED_PASSWORD || randomBytes(9).toString("base64url");
    await db.user.create({ data: { ...t, passwordHash: await bcrypt.hash(pw, 12) } });
    creds.push(`${t.role.padEnd(12)} ${t.email}  ${pw}`);
  }
  if (creds.length) {
    fs.writeFileSync("seed-credentials.txt", creds.join("\n") + "\n");
    console.log("New accounts (also written to seed-credentials.txt):\n" + creds.join("\n"));
  }

  // Deck import
  const dir = path.join(process.cwd(), "seed/deck");
  if (!fs.existsSync(dir) || process.env.SKIP_DECK) return;
  if (await db.design.count({ where: { tags: { has: "2027 ideas" } } })) return console.log("Deck already imported.");
  const manifest: Record<string, string[]> = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8"));
  const admin = await db.user.findUniqueOrThrow({ where: { email: "admin@jdoss.events" } });
  const collections = new Map<string, string>();
  const deckCol = await db.collection.create({
    data: { name: "2027 Ideas", slug: "2027-ideas", library: "WEDDING", description: "Our forward-looking edit of entrances, backdrops, ceilings and surroundings for the 2027 season." },
  });
  let total = 0;
  for (const s of SECTIONS) {
    const cat = await db.category.findUniqueOrThrow({ where: { library_slug: { library: "WEDDING", slug: s.category } } });
    if (s.collection && !collections.has(s.collection)) {
      const c = await db.collection.create({ data: { name: s.collection, slug: slugify(s.collection), library: "WEDDING", description: `A colour story from the 2027 Ideas edit.` } });
      collections.set(s.collection, c.id);
    }
    let n = 0;
    for (const [a, b] of s.pages) {
      for (let p = a; p <= b; p++) {
        const files = manifest[String(p)] ?? [];
        if (!files.length) continue;
        n++;
        const title = `${s.name} Study No. ${String(n).padStart(2, "0")}`;
        const d = await db.design.create({
          data: {
            library: "WEDDING", categoryId: cat.id, title, slug: `${slugify(title)}-${p}`,
            eventName: "2027 Ideas", year: 2027, tags: ["2027 ideas", s.tag], palette: [], colorFamilies: [],
            description: null, status: "PUBLISHED", isFeatured: FEATURED.has(p), sortOrder: p, createdById: admin.id,
            notes: `Imported from the “2027 Ideas” deck, page ${p}. Reference imagery: confirm rights before publishing publicly.`,
          },
        });
        let cover: string | null = null, palette: string[] = [];
        for (const [i, f] of files.entries()) {
          const m = await saveImage(fs.readFileSync(path.join(dir, f)), { designId: d.id, originalName: f, mime: "image/jpeg", userId: admin.id, sortOrder: i });
          if (!cover) { cover = m.id; palette = m.palette; }
        }
        await db.design.update({ where: { id: d.id }, data: { coverId: cover, palette, colorFamilies: [...new Set(palette.slice(0, 3).map(colorFamily))] } });
        await db.collectionItem.create({ data: { collectionId: deckCol.id, designId: d.id, sortOrder: total } });
        if (s.collection) await db.collectionItem.create({ data: { collectionId: collections.get(s.collection)!, designId: d.id, sortOrder: n } });
        total++;
        if (total % 20 === 0) console.log(`  imported ${total} designs…`);
      }
    }
  }
  await db.activity.create({ data: { userId: admin.id, action: "import", entityType: "library", summary: `imported ${total} designs from the 2027 Ideas deck` } });
  console.log(`Imported ${total} designs.`);
}

main().then(() => db.$disconnect()).catch((e) => { console.error(e); process.exit(1); });
