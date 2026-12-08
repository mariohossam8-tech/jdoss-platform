import Link from "next/link";
import { Plus } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { JOB_LABEL } from "@/lib/jobs";
import { pickVariant } from "@/lib/media-url";
import { PageHead, Card, timeAgo, bytes, Badge } from "@/components/admin-ui";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requireUser();
  const { denied } = await searchParams;
  const [byLib, mediaAgg, uploads, edited, favorites, jobs, activity, collections, newInquiries, jobsFailed] = await Promise.all([
    db.design.groupBy({ by: ["library", "status"], _count: true }),
    db.media.aggregate({ _sum: { sizeBytes: true }, _count: true }),
    db.media.findMany({ where: { designId: { not: null } }, orderBy: { createdAt: "desc" }, take: 12, include: { design: { select: { id: true, title: true } } } }),
    db.design.findMany({ orderBy: { updatedAt: "desc" }, take: 6, include: { category: true, cover: true } }),
    db.design.findMany({ where: { isFavorite: true }, orderBy: { updatedAt: "desc" }, take: 8, include: { cover: true } }),
    db.job.findMany({ orderBy: { createdAt: "desc" }, take: 6 }),
    db.activity.findMany({ orderBy: { createdAt: "desc" }, take: 12, include: { user: { select: { name: true } } } }),
    db.collection.findMany({ orderBy: { updatedAt: "desc" }, take: 5, include: { _count: { select: { items: true } } } }),
    db.inquiry.count({ where: { handled: false } }),
    db.job.count({ where: { status: "FAILED" } }),
  ]);
  const count = (lib: string, status?: string) => byLib.filter((r) => r.library === lib && (!status || r.status === status)).reduce((s, r) => s + r._count, 0);
  const stats = [
    { label: "Wedding designs", v: count("WEDDING"), sub: `${count("WEDDING", "DRAFT")} drafts · ${count("WEDDING", "ARCHIVED")} archived`, href: "/admin/designs?library=WEDDING" },
    { label: "Corporate designs", v: count("CORPORATE"), sub: `${count("CORPORATE", "DRAFT")} drafts · ${count("CORPORATE", "ARCHIVED")} archived`, href: "/admin/designs?library=CORPORATE" },
    { label: "Media files", v: mediaAgg._count, sub: `${bytes(Number(mediaAgg._sum.sizeBytes ?? 0))} originals stored`, href: null },
    can(user.role, "inquiries.view")
      ? { label: "New inquiries", v: newInquiries, sub: "awaiting a reply", href: "/admin/inquiries" }
      : { label: "Failed jobs", v: jobsFailed, sub: "can be retried", href: "/admin/jobs" },
  ];
  return (
    <>
      <PageHead title={`Good to see you, ${user.name.split(" ")[0]}.`} eyebrow="Dashboard">
        {can(user.role, "design.edit") && <Link href="/admin/designs/new" className="btn-dark"><Plus className="h-4 w-4" /> New design</Link>}
      </PageHead>
      <div className="space-y-6 p-6 md:p-10">
        {denied && <p role="alert" className="border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">Your role doesn’t include that area. Ask a Super Admin if you need access.</p>}
        <div className="grid grid-cols-2 gap-px border border-line bg-line lg:grid-cols-4">
          {stats.map((s) => {
            const inner = (<><p className="eyebrow text-[10px] text-taupe">{s.label}</p><p className="mt-3 font-display text-5xl">{s.v}</p><p className="mt-1 text-xs text-taupe">{s.sub}</p></>);
            return s.href ? <Link key={s.label} href={s.href} className="bg-ivory p-5 transition-colors hover:bg-paper">{inner}</Link> : <div key={s.label} className="bg-ivory p-5">{inner}</div>;
          })}
        </div>

        <div className="grid gap-6 xl:grid-cols-3">
          <Card title="Recent uploads" className="xl:col-span-2" action={<span className="text-xs text-taupe">{uploads.length ? timeAgo(uploads[0].createdAt) : ""}</span>}>
            {uploads.length ? (
              <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {uploads.map((m) => (
                  <li key={m.id}>
                    <Link href={`/admin/designs/${m.design!.id}`} title={m.design!.title} className="group relative block aspect-square overflow-hidden bg-sand">
                      {(m.kind === "IMAGE" || m.posterKey) && <img src={pickVariant(m, "sm")} alt={m.design!.title} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" />}
                      {m.kind === "VIDEO" && <span className="absolute bottom-1 left-1 bg-ink/70 px-1.5 text-[9px] uppercase text-ivory">Video</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-taupe">Nothing uploaded yet.</p>}
          </Card>
          <Card title="Team activity">
            <ol className="space-y-3 text-sm">
              {activity.map((a) => (
                <li key={a.id} className="flex gap-3">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-oxblood" aria-hidden />
                  <p><span className="font-medium">{a.user?.name ?? "Website"}</span> {a.summary} <span className="whitespace-nowrap text-xs text-taupe">· {timeAgo(a.createdAt)}</span></p>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="grid gap-6 xl:grid-cols-3">
          <Card title="Recently edited">
            <ul className="divide-y divide-line">
              {edited.map((d) => (
                <li key={d.id}>
                  <Link href={`/admin/designs/${d.id}`} className="flex items-center gap-3 py-2.5 hover:text-oxblood">
                    <span className="h-12 w-12 shrink-0 overflow-hidden bg-sand">{d.cover && <img src={pickVariant(d.cover, "sm")} alt="" className="h-full w-full object-cover" />}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm">{d.title}</span><span className="block text-xs text-taupe">{d.category.name} · {timeAgo(d.updatedAt)}</span></span>
                    <Badge s={d.status} />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="AI & processing history" action={<Link href="/admin/jobs" className="text-xs underline">All</Link>}>
            {jobs.length ? (
              <ul className="divide-y divide-line text-sm">
                {jobs.map((j) => (
                  <li key={j.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0"><span className="block truncate">{JOB_LABEL[j.type] ?? j.type}</span><span className="block text-xs text-taupe">{timeAgo(j.createdAt)}{j.message ? ` · ${j.message}` : ""}</span></span>
                    <Badge s={j.status} />
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-taupe">No background jobs yet. Uploading a video or running AI analysis on a design creates one.</p>}
          </Card>
          <Card title="Collections" action={<Link href="/admin/collections" className="text-xs underline">All</Link>}>
            <ul className="divide-y divide-line text-sm">
              {collections.map((c) => (
                <li key={c.id}><Link href={`/admin/collections/${c.id}`} className="flex justify-between py-2.5 hover:text-oxblood"><span>{c.name}</span><span className="text-xs text-taupe">{c._count.items} designs</span></Link></li>
              ))}
            </ul>
          </Card>
        </div>

        <Card title="Favourite designs">
          {favorites.length ? (
            <ul className="grid grid-cols-4 gap-3 md:grid-cols-8">
              {favorites.map((d) => (
                <li key={d.id}><Link href={`/admin/designs/${d.id}`} className="block"><span className="block aspect-[3/4] overflow-hidden bg-sand">{d.cover && <img src={pickVariant(d.cover, "sm")} alt="" className="h-full w-full object-cover" />}</span><span className="mt-1 block truncate text-xs">{d.title}</span></Link></li>
              ))}
            </ul>
          ) : <p className="text-sm text-taupe">Mark designs with the heart to keep them close at hand.</p>}
        </Card>
      </div>
    </>
  );
}
