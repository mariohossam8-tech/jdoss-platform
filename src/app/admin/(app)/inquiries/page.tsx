import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { PageHead, timeAgo } from "@/components/admin-ui";
import { HandledToggle } from "./toggle";

export default async function Inquiries() {
  await requireUser("inquiries.view");
  const list = await db.inquiry.findMany({ orderBy: [{ handled: "asc" }, { createdAt: "desc" }], take: 200 });
  return (
    <>
      <PageHead title="Inquiries" eyebrow={`${list.filter((i) => !i.handled).length} new`} />
      <div className="space-y-4 p-6 md:p-10">
        {list.length === 0 && <p className="text-taupe">No inquiries yet. They arrive here from the website’s inquiry forms.</p>}
        {list.map((i) => (
          <article key={i.id} className={`border bg-ivory p-5 ${i.handled ? "border-line opacity-60" : "border-ink/30"}`}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl">{i.name}</h2>
                <p className="text-sm"><a className="underline" href={`mailto:${i.email}`}>{i.email}</a>{i.phone && <> · <a className="underline" href={`tel:${i.phone}`}>{i.phone}</a></>}</p>
              </div>
              <div className="text-right text-xs text-taupe"><p>{timeAgo(i.createdAt)}</p><HandledToggle id={i.id} handled={i.handled} /></div>
            </div>
            <p className="mt-3 text-xs uppercase tracking-[0.14em] text-taupe">{[i.eventType, i.eventDate, i.guests && `${i.guests} guests`].filter(Boolean).join(" · ")}</p>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed">{i.message}</p>
          </article>
        ))}
      </div>
    </>
  );
}
