export function PageHead({ title, eyebrow, children }: { title: string; eyebrow?: string; children?: React.ReactNode }) {
  return (
    <header className="flex flex-col gap-4 border-b border-line bg-ivory px-6 py-8 md:flex-row md:items-end md:justify-between md:px-10">
      <div>
        {eyebrow && <p className="eyebrow text-[10px] text-oxblood">{eyebrow}</p>}
        <h1 className="display mt-2 text-4xl md:text-5xl">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap items-center gap-3">{children}</div>}
    </header>
  );
}

export function Card({ title, action, children, className = "" }: { title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`border border-line bg-ivory ${className}`}>
      {title && (
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="eyebrow text-[10px]">{title}</h2>
          {action}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function timeAgo(d: Date) {
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.round(h / 24);
  if (days < 30) return `${days} d ago`;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function bytes(n: number) {
  if (n < 1024) return `${n} B`;
  const u = ["KB", "MB", "GB", "TB"];
  let i = -1;
  do { n /= 1024; i++; } while (n >= 1024 && i < u.length - 1);
  return `${n.toFixed(n < 10 ? 1 : 0)} ${u[i]}`;
}

export const STATUS_STYLE: Record<string, string> = {
  PUBLISHED: "bg-success/10 text-success",
  DRAFT: "bg-gold/15 text-[#7a5f37]",
  ARCHIVED: "bg-stone/15 text-taupe",
  QUEUED: "bg-gold/15 text-[#7a5f37]",
  RUNNING: "bg-blue-100 text-blue-800",
  SUCCEEDED: "bg-success/10 text-success",
  FAILED: "bg-danger/10 text-danger",
  CANCELLED: "bg-stone/15 text-taupe",
};

export function Badge({ s, children }: { s: string; children?: React.ReactNode }) {
  return <span className={`inline-block px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.12em] ${STATUS_STYLE[s] ?? "bg-sand"}`}>{children ?? s.toLowerCase()}</span>;
}
