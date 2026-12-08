"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Library, MediaRole, Role } from "@prisma/client";
import { db } from "@/lib/db";
import { assertUser, createSession, destroySession, hashPassword, verifyLogin, AuthError } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { slugify, uniqueSlug } from "@/lib/slug";
import { colorFamily } from "@/lib/catalog";
import { deleteMediaFiles } from "@/lib/media";
import { encrypt, INTEGRATIONS, getSecret, type IntegrationKey } from "@/lib/secrets";
import { enqueue } from "@/lib/jobs";

export type Result = { ok?: boolean; error?: string; message?: string; errors?: Record<string, string> };

async function guard<T>(fn: () => Promise<T>): Promise<T | Result> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AuthError) return { error: e.message };
    if ((e as { digest?: string }).digest?.startsWith("NEXT_REDIRECT")) throw e;
    console.error(e);
    return { error: "Something went wrong. Please try again." };
  }
}

const refresh = () => revalidatePath("/", "layout");

/* ───────────── Auth ───────────── */
export async function login(_: Result, fd: FormData): Promise<Result> {
  const email = String(fd.get("email") || "");
  const password = String(fd.get("password") || "");
  if (!email || !password) return { error: "Enter your email and password." };
  const user = await verifyLogin(email, password);
  if (!user) return { error: "That email and password don’t match an active account." };
  await createSession(user.id);
  const next = String(fd.get("next") || "/admin");
  redirect(next.startsWith("/admin") ? next : "/admin");
}

export async function logout() {
  await destroySession();
  redirect("/admin/login");
}

/* ───────────── Designs ───────────── */
const designSchema = z.object({
  title: z.string().trim().min(2, "Give the design a name.").max(140),
  categoryId: z.string().min(1, "Choose a category."),
  eventName: z.string().trim().max(140).optional(),
  description: z.string().trim().max(6000).optional(),
  materials: z.string().trim().max(4000).optional(),
  productionNotes: z.string().trim().max(6000).optional(),
  dimensions: z.string().trim().max(1000).optional(),
  notes: z.string().trim().max(6000).optional(),
  style: z.string().trim().max(80).optional(),
  theme: z.string().trim().max(80).optional(),
  eventType: z.string().trim().max(80).optional(),
  productionType: z.string().trim().max(80).optional(),
  setting: z.enum(["", "INDOOR", "OUTDOOR", "BOTH"]).optional(),
  year: z.string().regex(/^(\d{4})?$/, "Use a four-digit year.").optional(),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]),
  tags: z.string().optional(),
  palette: z.string().optional(),
});

function parseDesign(fd: FormData) {
  const raw = Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
  const r = designSchema.safeParse(raw);
  if (!r.success) {
    const errors: Record<string, string> = {};
    r.error.issues.forEach((i) => (errors[String(i.path[0])] ??= i.message));
    return { errors, data: null };
  }
  const v = r.data;
  const n = (s?: string) => (s && s.length ? s : null);
  const palette = (v.palette ?? "").split(/[\s,]+/).map((h) => h.trim().toLowerCase()).filter((h) => /^#[0-9a-f]{6}$/.test(h)).slice(0, 12);
  const tags = [...new Set((v.tags ?? "").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 40);
  return {
    data: {
      title: v.title, categoryId: v.categoryId, eventName: n(v.eventName), description: n(v.description), materials: n(v.materials),
      productionNotes: n(v.productionNotes), dimensions: n(v.dimensions), notes: n(v.notes), style: n(v.style), theme: n(v.theme),
      eventType: n(v.eventType), productionType: n(v.productionType), setting: v.setting ? v.setting : null, year: v.year ? Number(v.year) : null,
      status: v.status, tags, palette, colorFamilies: [...new Set(palette.slice(0, 3).map(colorFamily))],
    },
    errors: null,
  };
}

export async function createDesign(_: Result, fd: FormData): Promise<Result> {
  const user = await assertUser("design.edit").catch((e) => e as Error);
  if (user instanceof Error) return { error: user.message };
  const p = parseDesign(fd);
  if (!p.data) return { errors: p.errors! };
  const cat = await db.category.findUnique({ where: { id: p.data.categoryId } });
  if (!cat) return { errors: { categoryId: "That category no longer exists." } };
  const d = await db.design.create({ data: { ...p.data, library: cat.library, slug: uniqueSlug(p.data.title), createdById: user.id } });
  await logActivity(user.id, "create", "design", d.id, `created “${d.title}” in ${cat.name}`);
  refresh();
  redirect(`/admin/designs/${d.id}?created=1`);
}

export async function updateDesign(id: string, _: Result, fd: FormData): Promise<Result> {
  return guard(async () => {
    const user = await assertUser("design.edit");
    const p = parseDesign(fd);
    if (!p.data) return { errors: p.errors! };
    const cat = await db.category.findUnique({ where: { id: p.data.categoryId } });
    if (!cat) return { errors: { categoryId: "That category no longer exists." } };
    const before = await db.design.findUniqueOrThrow({ where: { id } });
    await db.design.update({ where: { id }, data: { ...p.data, library: cat.library } });
    const moved = before.categoryId !== cat.id ? ` and moved it to ${cat.name}` : "";
    await logActivity(user.id, "update", "design", id, `edited “${p.data.title}”${moved}`);
    refresh();
    return { ok: true, message: "Saved." };
  }) as Promise<Result>;
}

export async function toggleDesignFlag(id: string, flag: "isFavorite" | "isFeatured") {
  return guard(async () => {
    const user = await assertUser("design.edit");
    const d = await db.design.findUniqueOrThrow({ where: { id } });
    await db.design.update({ where: { id }, data: { [flag]: !d[flag] } });
    await logActivity(user.id, flag === "isFavorite" ? "favorite" : "feature", "design", id, `${d[flag] ? "removed" : "marked"} “${d.title}” ${d[flag] ? "from" : "as"} ${flag === "isFavorite" ? "favourite" : "featured"}`);
    refresh();
    return { ok: true };
  });
}

export async function deleteDesign(id: string) {
  const user = await assertUser("design.delete");
  const d = await db.design.findUnique({ where: { id }, include: { media: true } });
  if (!d) redirect("/admin/designs");
  await db.design.update({ where: { id }, data: { coverId: null } });
  await db.design.delete({ where: { id } });
  await Promise.all(d.media.map(deleteMediaFiles));
  await logActivity(user.id, "delete", "design", null, `deleted “${d.title}”`);
  refresh();
  redirect(`/admin/designs?library=${d.library}&deleted=1`);
}

export async function bulkDesigns(ids: string[], op: string, arg?: string): Promise<Result> {
  return guard(async () => {
    const user = await assertUser(op === "delete" ? "design.delete" : op === "collect" ? "collection.manage" : "design.edit");
    if (!ids.length) return { error: "Select at least one design." };
    const where = { id: { in: ids } };
    let summary = "";
    switch (op) {
      case "publish": case "draft": case "archive": {
        const status = op === "publish" ? "PUBLISHED" : op === "draft" ? "DRAFT" : "ARCHIVED";
        await db.design.updateMany({ where, data: { status } });
        summary = `${op === "archive" ? "archived" : op === "publish" ? "published" : "moved to draft"} ${ids.length} designs`;
        break;
      }
      case "favorite": case "unfavorite":
        await db.design.updateMany({ where, data: { isFavorite: op === "favorite" } });
        summary = `${op === "favorite" ? "favourited" : "unfavourited"} ${ids.length} designs`;
        break;
      case "feature": case "unfeature":
        await db.design.updateMany({ where, data: { isFeatured: op === "feature" } });
        summary = `${op === "feature" ? "featured" : "unfeatured"} ${ids.length} designs`;
        break;
      case "move": {
        const cat = await db.category.findUnique({ where: { id: arg ?? "" } });
        if (!cat) return { error: "Choose a category to move to." };
        await db.design.updateMany({ where, data: { categoryId: cat.id, library: cat.library } });
        summary = `moved ${ids.length} designs to ${cat.name}`;
        break;
      }
      case "collect": {
        const col = await db.collection.findUnique({ where: { id: arg ?? "" } });
        if (!col) return { error: "Choose a collection." };
        const start = await db.collectionItem.count({ where: { collectionId: col.id } });
        await db.collectionItem.createMany({ data: ids.map((designId, i) => ({ collectionId: col.id, designId, sortOrder: start + i })), skipDuplicates: true });
        summary = `added ${ids.length} designs to “${col.name}”`;
        break;
      }
      case "autotag": {
        for (const id of ids) await enqueue("ai.autotag", { designId: id }, user.id, 2);
        summary = `queued AI analysis for ${ids.length} designs`;
        break;
      }
      case "delete": {
        const ms = await db.media.findMany({ where: { designId: { in: ids } } });
        await db.design.updateMany({ where, data: { coverId: null } });
        await db.design.deleteMany({ where });
        await Promise.all(ms.map(deleteMediaFiles));
        summary = `deleted ${ids.length} designs`;
        break;
      }
      default:
        return { error: "Unknown action." };
    }
    await logActivity(user.id, op, "design", null, summary);
    refresh();
    return { ok: true, message: summary.charAt(0).toUpperCase() + summary.slice(1) + "." };
  }) as Promise<Result>;
}

/* ───────────── Media ───────────── */
export async function reorderMedia(designId: string, ids: string[]): Promise<Result> {
  return guard(async () => {
    await assertUser("design.edit");
    await db.$transaction(ids.map((id, i) => db.media.updateMany({ where: { id, designId }, data: { sortOrder: i } })));
    await db.design.update({ where: { id: designId }, data: { updatedAt: new Date() } });
    refresh();
    return { ok: true };
  }) as Promise<Result>;
}

export async function setCover(designId: string, mediaId: string): Promise<Result> {
  return guard(async () => {
    const user = await assertUser("design.edit");
    const m = await db.media.findFirstOrThrow({ where: { id: mediaId, designId } });
    const d = await db.design.update({ where: { id: designId }, data: { coverId: m.id } });
    await logActivity(user.id, "cover", "design", designId, `changed the cover of “${d.title}”`);
    refresh();
    return { ok: true };
  }) as Promise<Result>;
}

export async function setMediaRole(mediaId: string, role: MediaRole): Promise<Result> {
  return guard(async () => {
    await assertUser("design.edit");
    await db.media.update({ where: { id: mediaId }, data: { role } });
    refresh();
    return { ok: true };
  }) as Promise<Result>;
}

export async function deleteMedia(mediaId: string): Promise<Result> {
  return guard(async () => {
    const user = await assertUser("design.edit");
    const m = await db.media.findUniqueOrThrow({ where: { id: mediaId }, include: { coverOf: true, design: true } });
    if (m.coverOf) {
      const next = await db.media.findFirst({ where: { designId: m.designId, id: { not: m.id }, kind: "IMAGE" }, orderBy: { sortOrder: "asc" } });
      await db.design.update({ where: { id: m.coverOf.id }, data: { coverId: next?.id ?? null } });
    }
    await db.media.delete({ where: { id: mediaId } });
    await deleteMediaFiles(m);
    if (m.design) await logActivity(user.id, "delete-media", "design", m.design.id, `removed an image from “${m.design.title}”`);
    refresh();
    return { ok: true };
  }) as Promise<Result>;
}

/** After uploading a replacement file, swap it into the old one's place and remove the old file. */
export async function replaceMedia(oldId: string, newId: string): Promise<Result> {
  return guard(async () => {
    const user = await assertUser("design.edit");
    const old = await db.media.findUniqueOrThrow({ where: { id: oldId }, include: { coverOf: true, design: true } });
    await db.media.update({ where: { id: newId }, data: { sortOrder: old.sortOrder, role: old.role, alt: old.alt, caption: old.caption } });
    if (old.coverOf) await db.design.update({ where: { id: old.coverOf.id }, data: { coverId: newId } });
    await db.media.delete({ where: { id: oldId } });
    await deleteMediaFiles(old);
    if (old.design) await logActivity(user.id, "replace-media", "design", old.design.id, `replaced an image in “${old.design.title}”`);
    refresh();
    return { ok: true };
  }) as Promise<Result>;
}

export async function paletteFromMedia(designId: string, mediaId: string): Promise<Result> {
  return guard(async () => {
    await assertUser("design.edit");
    const m = await db.media.findFirstOrThrow({ where: { id: mediaId, designId } });
    await db.design.update({ where: { id: designId }, data: { palette: m.palette, colorFamilies: [...new Set(m.palette.slice(0, 3).map(colorFamily))] } });
    refresh();
    return { ok: true };
  }) as Promise<Result>;
}

/* ───────────── Categories ───────────── */
export async function createCategory(library: Library, name: string, description?: string): Promise<Result> {
  return guard(async () => {
    const user = await assertUser("category.manage");
    const n = name.trim();
    if (n.length < 2) return { error: "Category name is too short." };
    const slug = slugify(n);
    if (await db.category.findUnique({ where: { library_slug: { library, slug } } })) return { error: "A category with that name already exists." };
    const max = await db.category.aggregate({ where: { library }, _max: { sortOrder: true } });
    await db.category.create({ data: { library, name: n, slug, description: description?.trim() || null, sortOrder: (max._max.sortOrder ?? 0) + 1 } });
    await logActivity(user.id, "create", "category", null, `created the category “${n}”`);
    refresh();
    return { ok: true };
  }) as Promise<Result>;
}

export async function updateCategory(id: string, name: string, description: string): Promise<Result> {
  return guard(async () => {
    const user = await assertUser("category.manage");
    const c = await db.category.findUniqueOrThrow({ where: { id } });
    const n = name.trim();
    if (n.length < 2) return { error: "Category name is too short." };
    const slug = slugify(n);
    const clash = await db.category.findUnique({ where: { library_slug: { library: c.library, slug } } });
    if (clash && clash.id !== id) return { error: "Another category already has that name." };
    await db.category.update({ where: { id }, data: { name: n, slug, description: description.trim() || null } });
    if (c.name !== n) await logActivity(user.id, "rename", "category", id, `renamed “${c.name}” to “${n}”`);
    refresh();
    return { ok: true };
  }) as Promise<Result>;
}

export async function reorderCategories(ids: string[]): Promise<Result> {
  return guard(async () => {
    await assertUser("category.manage");
    await db.$transaction(ids.map((id, i) => db.category.update({ where: { id }, data: { sortOrder: i } })));
    refresh();
    return { ok: true };
  }) as Promise<Result>;
}

export async function deleteCategory(id: string, moveTo?: string): Promise<Result> {
  return guard(async () => {
    const user = await assertUser("category.manage");
    const c = await db.category.findUniqueOrThrow({ where: { id }, include: { _count: { select: { designs: true } } } });
    if (c._count.designs > 0) {
      const target = moveTo ? await db.category.findUnique({ where: { id: moveTo } }) : null;
      if (!target || target.id === id) return { error: `“${c.name}” still holds ${c._count.designs} designs. Choose where to move them first.` };
      await db.design.updateMany({ where: { categoryId: id }, data: { categoryId: target.id, library: target.library } });
    }
    await db.category.delete({ where: { id } });
    await logActivity(user.id, "delete", "category", null, `deleted the category “${c.name}”`);
    refresh();
    return { ok: true };
  }) as Promise<Result>;
}

/* ───────────── Collections ───────────── */
export async function saveCollection(id: string | null, fd: FormData): Promise<Result> {
  return guard(async () => {
    const user = await assertUser("collection.manage");
    const name = String(fd.get("name") || "").trim();
    if (name.length < 2) return { error: "Give the collection a name." };
    const data = {
      name,
      description: String(fd.get("description") || "").trim() || null,
      isPublic: fd.get("isPublic") === "on",
      library: (["WEDDING", "CORPORATE"].includes(String(fd.get("library"))) ? fd.get("library") : null) as Library | null,
    };
    if (id) await db.collection.update({ where: { id }, data });
    else {
      const c = await db.collection.create({ data: { ...data, slug: uniqueSlug(name) } });
      await logActivity(user.id, "create", "collection", c.id, `created the collection “${name}”`);
      refresh();
      redirect(`/admin/collections/${c.id}`);
    }
    refresh();
    return { ok: true, message: "Saved." };
  }) as Promise<Result>;
}

export async function deleteCollection(id: string) {
  const user = await assertUser("collection.manage");
  const c = await db.collection.delete({ where: { id } });
  await logActivity(user.id, "delete", "collection", null, `deleted the collection “${c.name}”`);
  refresh();
  redirect("/admin/collections");
}

export async function collectionItems(id: string, designIds: string[]): Promise<Result> {
  return guard(async () => {
    await assertUser("collection.manage");
    await db.$transaction([
      db.collectionItem.deleteMany({ where: { collectionId: id, designId: { notIn: designIds } } }),
      ...designIds.map((designId, i) => db.collectionItem.update({ where: { collectionId_designId: { collectionId: id, designId } }, data: { sortOrder: i } })),
    ]);
    refresh();
    return { ok: true };
  }) as Promise<Result>;
}

/* ───────────── Team ───────────── */
const ROLES: Role[] = ["SUPER_ADMIN", "CREATIVE", "PRODUCTION", "MANAGEMENT"];

export async function createTeamMember(_: Result, fd: FormData): Promise<Result> {
  return guard(async () => {
    const user = await assertUser("team.manage");
    const email = String(fd.get("email") || "").trim().toLowerCase();
    const name = String(fd.get("name") || "").trim();
    const role = String(fd.get("role")) as Role;
    const password = String(fd.get("password") || "");
    if (!z.string().email().safeParse(email).success) return { errors: { email: "Enter a valid email." } };
    if (name.length < 2) return { errors: { name: "Enter a name." } };
    if (!ROLES.includes(role)) return { errors: { role: "Choose a role." } };
    if (password.length < 10) return { errors: { password: "Use at least 10 characters." } };
    if (await db.user.findUnique({ where: { email } })) return { errors: { email: "Someone already uses that email." } };
    await db.user.create({ data: { email, name, role, passwordHash: await hashPassword(password) } });
    await logActivity(user.id, "create", "user", null, `added ${name} to the team`);
    revalidatePath("/admin/team");
    return { ok: true, message: `${name} can now sign in.` };
  }) as Promise<Result>;
}

export async function updateTeamMember(id: string, patch: { role?: Role; active?: boolean; password?: string }): Promise<Result> {
  return guard(async () => {
    const user = await assertUser("team.manage");
    if (id === user.id && (patch.active === false || (patch.role && patch.role !== "SUPER_ADMIN"))) return { error: "You can’t demote or deactivate your own account." };
    const data: { role?: Role; active?: boolean; passwordHash?: string } = {};
    if (patch.role && ROLES.includes(patch.role)) data.role = patch.role;
    if (typeof patch.active === "boolean") data.active = patch.active;
    if (patch.password) {
      if (patch.password.length < 10) return { error: "Use at least 10 characters." };
      data.passwordHash = await hashPassword(patch.password);
    }
    const u = await db.user.update({ where: { id }, data });
    if (data.active === false || data.passwordHash) await db.session.deleteMany({ where: { userId: id } });
    await logActivity(user.id, "update", "user", id, `updated ${u.name}’s account`);
    revalidatePath("/admin/team");
    return { ok: true, message: patch.password ? "Password changed. Their other sessions were signed out." : "Updated." };
  }) as Promise<Result>;
}

/* ───────────── Integrations ───────────── */
export async function saveIntegration(key: IntegrationKey, value: string): Promise<Result> {
  return guard(async () => {
    const user = await assertUser("integrations.manage");
    if (!INTEGRATIONS.some((i) => i.key === key)) return { error: "Unknown integration." };
    const v = value.trim();
    if (v.length < 12) return { error: "That doesn’t look like a complete key." };
    await db.integrationSetting.upsert({
      where: { key },
      update: { cipher: encrypt(v), hint: `…${v.slice(-4)}`, updatedBy: user.name },
      create: { key, cipher: encrypt(v), hint: `…${v.slice(-4)}`, updatedBy: user.name },
    });
    await logActivity(user.id, "integration", "setting", key, `updated the ${INTEGRATIONS.find((i) => i.key === key)!.name} key`);
    revalidatePath("/admin/integrations");
    return { ok: true, message: "Key saved and encrypted." };
  }) as Promise<Result>;
}

export async function removeIntegration(key: IntegrationKey): Promise<Result> {
  return guard(async () => {
    const user = await assertUser("integrations.manage");
    await db.integrationSetting.deleteMany({ where: { key } });
    await logActivity(user.id, "integration", "setting", key, `removed the ${key} key`);
    revalidatePath("/admin/integrations");
    return { ok: true };
  }) as Promise<Result>;
}

export async function testIntegration(key: IntegrationKey): Promise<Result> {
  return guard(async () => {
    await assertUser("integrations.manage");
    const secret = await getSecret(key);
    if (!secret) return { error: "No key saved yet." };
    const res =
      key === "ANTHROPIC_API_KEY"
        ? await fetch("https://api.anthropic.com/v1/models?limit=1", { headers: { "x-api-key": secret, "anthropic-version": "2023-06-01" } })
        : await fetch("https://api.replicate.com/v1/account", { headers: { Authorization: `Bearer ${secret}` } });
    if (res.ok) return { ok: true, message: "Connected. The key works." };
    return { error: res.status === 401 || res.status === 403 ? "The service rejected this key." : `The service answered ${res.status}. Try again shortly.` };
  }) as Promise<Result>;
}

/* ───────────── Jobs & inquiries ───────────── */
export async function retryJob(id: string): Promise<Result> {
  return guard(async () => {
    const user = await assertUser("ai.run");
    await db.job.update({ where: { id }, data: { status: "QUEUED", attempts: 0, error: null, progress: 0, message: "Queued for retry", runAt: new Date(), lockedAt: null } });
    await logActivity(user.id, "retry", "job", id, "retried a background job");
    revalidatePath("/admin/jobs");
    return { ok: true };
  }) as Promise<Result>;
}

export async function cancelJob(id: string): Promise<Result> {
  return guard(async () => {
    await assertUser("ai.run");
    await db.job.updateMany({ where: { id, status: "QUEUED" }, data: { status: "CANCELLED", finishedAt: new Date() } });
    revalidatePath("/admin/jobs");
    return { ok: true };
  }) as Promise<Result>;
}

export async function queueAutotag(designId: string): Promise<Result> {
  return guard(async () => {
    const user = await assertUser("ai.run");
    await enqueue("ai.autotag", { designId }, user.id, 2);
    revalidatePath(`/admin/designs/${designId}`);
    return { ok: true, message: "AI analysis queued. Suggestions appear here when it finishes." };
  }) as Promise<Result>;
}

export async function applySuggestions(designId: string, jobId: string, fields: string[]): Promise<Result> {
  return guard(async () => {
    const user = await assertUser("design.edit");
    const job = await db.job.findUniqueOrThrow({ where: { id: jobId } });
    const s = (job.result ?? {}) as Record<string, unknown>;
    const d = await db.design.findUniqueOrThrow({ where: { id: designId } });
    const data: Record<string, unknown> = {};
    for (const f of fields) {
      if (f === "tags" && Array.isArray(s.tags)) data.tags = [...new Set([...d.tags, ...(s.tags as string[]).map((t) => t.toLowerCase())])];
      else if (f === "setting" && ["INDOOR", "OUTDOOR", "BOTH"].includes(String(s.setting))) data.setting = s.setting;
      else if (["title", "description", "style", "theme", "materials"].includes(f) && typeof s[f] === "string") data[f] = s[f];
    }
    await db.design.update({ where: { id: designId }, data });
    await logActivity(user.id, "ai-apply", "design", designId, `applied AI suggestions to “${d.title}”`);
    refresh();
    return { ok: true, message: "Applied." };
  }) as Promise<Result>;
}

export async function markInquiry(id: string, handled: boolean): Promise<Result> {
  return guard(async () => {
    await assertUser("inquiries.view");
    await db.inquiry.update({ where: { id }, data: { handled } });
    revalidatePath("/admin/inquiries");
    return { ok: true };
  }) as Promise<Result>;
}
