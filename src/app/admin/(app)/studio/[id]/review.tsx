"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Star, Check, X, Download, Sparkles, Ban, Undo2, ChevronLeft, ChevronRight, Settings2, Trash2, FolderPlus, Loader2, RotateCw, Pencil } from "lucide-react";
import type { Library } from "@prisma/client";
import { AREA_LABEL, ENHANCE_METHODS, STATUS_TEXT, fmtTime, type EnhanceMethod, type StudioSettings, type StudioStats } from "@/lib/video-studio";
import { BeforeAfter } from "@/components/before-after";
import { SettingsFields } from "../new-extraction";
import { deleteProject, enhanceFrames, removeEnhancement, renameProject, rerunExtraction, retryCuration, saveToLibrary, setFrames, type StudioResult } from "../../../studio-actions";

export type FrameView = {
  id: string; t: number; shot: number; sm: string; md: string; lg: string; full: string;
  enhSm: string | null; enhMd: string | null; enhLg: string | null; enhFull: string | null; w: number; h: number; ew: number | null; eh: number | null; method: string | null; blur: string | null;
  sharpness: number; exposure: number; tech: number; ai: number | null; score: number;
  area: string | null; shotType: string | null; caption: string | null; tags: string[]; note: string | null; palette: string[];
  picked: boolean; starred: boolean; rejected: boolean; saved: string | null;
};
type Project = {
  id: string; title: string; status: string; error: string | null; library: Library; video: string; originalName: string | null; size: number;
  width: number | null; height: number | null; fps: number | null; duration: number | null; stats: StudioStats; settings: StudioSettings;
};
type Status = { status: string; error: string | null; frames: number; job: { status: string; progress: number; message: string | null; error: string | null; attempts: number; maxAttempts: number } | null; enhancing: { frameId: string; status: string; progress: number; message: string | null }[]; failedEnhance: { frameId: string; error: string | null }[] };
type View = "picked" | "all" | "starred" | "rejected";

const pctScore = (s: number) => Math.round(Math.max(0, Math.min(1, s)) * 100);

export function Review({ project: p, frames, categories, designs, saved, hasClaude, hasReplicate, canSave }: {
  project: Project; frames: FrameView[]; categories: { id: string; name: string }[]; designs: { id: string; title: string; category: string }[];
  saved: { id: string; title: string }[]; hasClaude: boolean; hasReplicate: boolean; canSave: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ text: string; error?: boolean; links?: { id: string; title: string }[] } | null>(null);
  const [view, setView] = useState<View>(frames.some((f) => f.picked) ? "picked" : "all");
  const [area, setArea] = useState<string | null>(null);
  const [sort, setSort] = useState<"time" | "score">("time");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [panel, setPanel] = useState<"settings" | "save" | null>(null);
  const [status, setStatus] = useState<Status | null>(null);

  const processing = ["QUEUED", "ANALYZING", "CURATING"].includes(status?.status ?? p.status);
  const enhancing = useMemo(() => new Map((status?.enhancing ?? []).map((e) => [e.frameId, e])), [status]);

  // Poll real job state while anything is running; refresh the page data when it changes.
  const sig = useRef("");
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const r = await fetch(`/api/studio/${p.id}/status`, { cache: "no-store" });
        if (r.ok) {
          const s = (await r.json()) as Status;
          if (!alive) return;
          setStatus(s);
          const next = `${s.status}|${s.frames}|${s.enhancing.map((e) => e.frameId).sort().join(",")}`;
          if (sig.current && sig.current !== next) router.refresh();
          sig.current = next;
          const busy = ["QUEUED", "ANALYZING", "CURATING"].includes(s.status) || s.enhancing.length > 0;
          timer = setTimeout(tick, busy ? 2000 : 15000);
          return;
        }
      } catch {}
      timer = setTimeout(tick, 5000);
    };
    tick();
    return () => { alive = false; clearTimeout(timer); };
  }, [p.id, router]);

  const act = (fn: () => Promise<StudioResult>, ok?: string) =>
    start(async () => {
      const r = await fn();
      if (r.error) setMsg({ text: r.error, error: true });
      else {
        if (r.message || ok) setMsg({ text: r.message ?? ok!, links: r.designs });
        router.refresh();
        // pick up newly queued jobs straight away
        fetch(`/api/studio/${p.id}/status`, { cache: "no-store" }).then((x) => x.json()).then((s: Status) => { setStatus(s); sig.current = `${s.status}|${s.frames}|${s.enhancing.map((e) => e.frameId).sort().join(",")}`; }).catch(() => {});
      }
    });

  const counts = useMemo(() => ({
    picked: frames.filter((f) => f.picked).length,
    all: frames.filter((f) => !f.rejected).length,
    starred: frames.filter((f) => f.starred).length,
    rejected: frames.filter((f) => f.rejected).length,
  }), [frames]);

  const inView = useMemo(() => {
    const base = frames.filter((f) => (view === "picked" ? f.picked : view === "starred" ? f.starred : view === "rejected" ? f.rejected : !f.rejected));
    return base;
  }, [frames, view]);
  const areaCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const f of inView) m.set(f.area ?? "_", (m.get(f.area ?? "_") ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [inView]);
  const shown = useMemo(() => {
    const list = inView.filter((f) => !area || (f.area ?? "_") === area);
    return sort === "score" ? [...list].sort((a, b) => b.score - a.score) : list;
  }, [inView, area, sort]);

  useEffect(() => setSel((s) => new Set([...s].filter((id) => frames.some((f) => f.id === id)))), [frames]);
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const ids = [...sel];
  const hasAi = frames.some((f) => f.ai !== null);
  const zipHref = (q: string) => `/api/studio/${p.id}/zip?${q}`;

  const job = status?.job;
  const progress = job?.status === "RUNNING" ? job.progress : job?.status === "QUEUED" ? 0 : null;

  return (
    <div className="pb-32">
      {/* Header */}
      <header className="border-b border-line bg-ivory px-6 pb-6 pt-3 md:px-10">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="eyebrow text-[10px] text-oxblood">Video to photo · {p.library === "WEDDING" ? "Wedding" : "Corporate"}</p>
            <Title id={p.id} title={p.title} />
            <p className="mt-2 text-xs text-taupe">
              {[p.originalName, p.duration && fmtTime(p.duration).replace(/\.\d$/, ""), p.width && `${p.width}×${p.height}`, p.fps && `${Math.round(p.fps * 100) / 100} fps`, `${(p.size / 1024 / 1024).toFixed(0)} MB`].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {counts.picked > 0 && <EnhanceMenu hasReplicate={hasReplicate} disabled={pending} label={`Fix all ${counts.picked}`} onPick={(m) => act(() => enhanceFrames(p.id, frames.filter((f) => f.picked).map((f) => f.id), m))} />}
            {counts.picked > 0 && <a href={zipHref("version=best")} className="btn-dark"><Download className="h-4 w-4" strokeWidth={1.5} />Download set (ZIP)</a>}
            <button type="button" onClick={() => setPanel(panel === "settings" ? null : "settings")} aria-expanded={panel === "settings"} className="btn-light"><Settings2 className="h-4 w-4" strokeWidth={1.5} />Settings</button>
            <button type="button" disabled={pending} onClick={() => { if (confirmDelete()) act(() => deleteProject(p.id)); }} className="btn-ghost text-danger" aria-label="Delete extraction"><Trash2 className="h-4 w-4" strokeWidth={1.5} /></button>
          </div>
        </div>
        {panel === "settings" && <RerunPanel p={p} hasClaude={hasClaude} disabled={pending || processing} onRun={(s) => { setPanel(null); act(() => rerunExtraction(p.id, s)); }} />}
      </header>

      <div className="px-6 md:px-10">
        {/* Status */}
        {(processing || (status?.status ?? p.status) === "FAILED") && (
          <section aria-live="polite" className="mt-6 border border-line bg-ivory p-5">
            {(status?.status ?? p.status) === "FAILED" ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><p className="font-medium text-danger">Extraction failed</p><p className="mt-1 text-sm text-taupe">{status?.error ?? p.error ?? job?.error}</p></div>
                <button type="button" className="btn-light" disabled={pending} onClick={() => act(() => rerunExtraction(p.id, p.settings))}><RotateCw className="h-4 w-4" />Try again</button>
              </div>
            ) : (
              <>
                <div className="flex items-baseline justify-between gap-4">
                  <p className="flex items-center gap-2 font-medium"><Loader2 className="h-4 w-4 animate-spin text-oxblood" />{STATUS_TEXT[status?.status ?? p.status]}</p>
                  {progress !== null && <span className="text-sm tabular-nums">{progress}%</span>}
                </div>
                <div className="mt-3 h-1 bg-sand"><div className="h-full bg-ink transition-[width] duration-700" style={{ width: `${progress ?? 0}%` }} /></div>
                <p className="mt-2 text-xs text-taupe">
                  {job?.status === "QUEUED" ? (job.attempts > 0 ? `Retrying after an error (attempt ${job.attempts + 1} of ${job.maxAttempts}).` : "Queued. It starts as soon as the worker is free.") : `${job?.message ?? "Starting"}.`}
                  {" "}You can leave this page; processing continues in the background.
                </p>
              </>
            )}
          </section>
        )}

        {/* Facts */}
        {frames.length > 0 && <Facts stats={p.stats} frames={frames.length} />}
        {p.stats.lowQuality && !processing && (
          <p className="mt-4 border border-gold/40 bg-gold/10 px-4 py-3 text-sm">This video is dark or soft throughout, so these are its best available moments.{p.stats.autoFixed ? ` ${p.stats.autoFixed} photos are being fixed automatically; compare before and after in each photo.` : " Use “Fix all” above to brighten and sharpen them."}{!hasReplicate && " For stronger results, add a Replicate token under Integrations and use AI deblur."}</p>
        )}
        {p.stats.aiSkipped && !processing && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border border-gold/40 bg-gold/10 px-4 py-3 text-sm">
            <span>{p.stats.aiSkipped}</span>
            {hasClaude ? <button type="button" disabled={pending} className="btn-light min-h-9" onClick={() => act(() => retryCuration(p.id))}>Run AI review</button> : <Link href="/admin/integrations" className="link-line text-sm">Open Integrations</Link>}
          </div>
        )}
        {(status?.failedEnhance.length ?? 0) > 0 && (
          <div role="alert" className="mt-4 border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
            {status!.failedEnhance.map((e, i) => { const fr = frames.find((x) => x.id === e.frameId); return <p key={i}>Enhancement of the frame at {fr ? fmtTime(fr.t) : "?"} failed: {e.error}</p>; })}
          </div>
        )}
        {saved.length > 0 && (
          <p className="mt-4 text-sm text-taupe">Saved to the library: {saved.map((d, i) => <span key={d.id}>{i > 0 && ", "}<Link href={`/admin/designs/${d.id}`} className="underline">{d.title}</Link></span>)}</p>
        )}
        {msg && (
          <p role={msg.error ? "alert" : "status"} className={`mt-4 flex items-start justify-between gap-3 border px-4 py-3 text-sm ${msg.error ? "border-danger/30 bg-danger/5 text-danger" : "border-success/30 bg-success/5"}`}>
            <span>{msg.text}{msg.links?.map((d) => <Link key={d.id} href={`/admin/designs/${d.id}`} className="ml-2 underline">Open “{d.title}”</Link>)}</span>
            <button type="button" onClick={() => setMsg(null)} aria-label="Dismiss" className="-m-1 p-1"><X className="h-4 w-4" /></button>
          </p>
        )}

        {/* Toolbar */}
        {frames.length > 0 && (
          <div className="sticky top-0 z-20 -mx-6 mt-6 border-b border-line bg-paper/95 px-6 py-3 backdrop-blur md:-mx-10 md:px-10 lg:top-0">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <div role="tablist" aria-label="Which frames" className="flex border border-line bg-ivory">
                {([["picked", hasAi ? "AI selection" : "Best set"], ["all", "All candidates"], ["starred", "Starred"], ["rejected", "Rejected"]] as [View, string][]).map(([k, l]) => (
                  <button key={k} role="tab" aria-selected={view === k} onClick={() => { setView(k); setArea(null); }}
                    className={`min-h-10 px-3 text-[12px] transition-colors ${view === k ? "bg-ink text-ivory" : "hover:bg-sand"}`}>{l} <span className="tabular-nums opacity-60">{counts[k]}</span></button>
                ))}
              </div>
              <label className="flex items-center gap-2 text-xs text-taupe">Sort
                <select value={sort} onChange={(e) => setSort(e.target.value as "time")} className="field min-h-10 w-auto py-1.5 text-sm"><option value="time">Timeline</option><option value="score">Best first</option></select>
              </label>
              <div className="ml-auto flex items-center gap-3 text-xs">
                <button type="button" className="underline" onClick={() => setSel(new Set(shown.map((f) => f.id)))}>Select all {shown.length}</button>
                {sel.size > 0 && <button type="button" className="underline" onClick={() => setSel(new Set())}>Clear</button>}
              </div>
            </div>
            {areaCounts.length > 1 && (
              <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto">
                <Chip on={!area} onClick={() => setArea(null)}>All areas</Chip>
                {areaCounts.map(([a, n]) => <Chip key={a} on={area === a} onClick={() => setArea(area === a ? null : a)}>{a === "_" ? "Not yet labelled" : AREA_LABEL[a] ?? a} <span className="opacity-60">{n}</span></Chip>)}
              </div>
            )}
          </div>
        )}

        {/* Grid */}
        {frames.length > 0 && shown.length === 0 && <p className="py-16 text-center text-sm text-taupe">No frames here yet.</p>}
        <ul className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
          {shown.map((f) => (
            <li key={f.id} className={`group relative border bg-ivory transition-colors ${sel.has(f.id) ? "border-ink ring-1 ring-ink" : "border-line"} ${f.rejected ? "opacity-60" : ""}`}>
              <button type="button" onClick={() => setOpen(f.id)} className="block w-full text-left" aria-label={`Open frame at ${fmtTime(f.t)}${f.area ? `, ${AREA_LABEL[f.area]}` : ""}`}>
                <div className="relative overflow-hidden bg-sand" style={{ aspectRatio: `${f.w} / ${f.h}`, backgroundImage: f.blur ? `url(${f.blur})` : undefined, backgroundSize: "cover" }}>
                  <img src={f.enhSm ?? f.sm} alt={f.caption ?? ""} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" />
                  <span className="absolute bottom-1.5 left-1.5 bg-ink/70 px-1.5 py-0.5 text-[10px] tabular-nums text-ivory">{fmtTime(f.t)}</span>
                  {f.enhFull && <span className="absolute bottom-1.5 right-1.5 flex items-center gap-1 bg-gold px-1.5 py-0.5 text-[10px] text-ink"><Sparkles className="h-3 w-3" />{f.method?.startsWith("pro") ? "Pro" : f.method?.includes("2x") || f.method === "ai-restore" ? `Fixed · ${f.ew}px` : f.method?.includes("4x") ? `${f.ew}px` : "Fixed"}</span>}
                  {enhancing.has(f.id) && <span className="absolute inset-0 grid place-items-center bg-ink/40 text-xs text-ivory"><span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Enhancing {enhancing.get(f.id)!.progress}%</span></span>}
                </div>
                <div className="px-2.5 pb-2.5 pt-2">
                  <p className="truncate text-[13px]">{f.area ? AREA_LABEL[f.area] : `Shot ${f.shot + 1}`}{f.shotType && <span className="text-taupe"> · {f.shotType}</span>}</p>
                  <div className="mt-1.5 flex items-center gap-2" title={`Score ${pctScore(f.score)}`}>
                    <span className="h-0.5 flex-1 bg-sand"><span className="block h-full bg-oxblood" style={{ width: `${pctScore(f.score)}%` }} /></span>
                    <span className="text-[10px] tabular-nums text-taupe">{pctScore(f.score)}</span>
                  </div>
                </div>
              </button>
              <label className="absolute left-1.5 top-1.5 grid h-9 w-9 cursor-pointer place-items-center bg-ivory/90 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 has-[:checked]:opacity-100 has-[:focus-visible]:opacity-100">
                <input type="checkbox" checked={sel.has(f.id)} onChange={() => toggle(f.id)} aria-label="Select frame" className="h-4 w-4 accent-ink" />
              </label>
              <div className="absolute right-1.5 top-1.5 flex gap-1">
                {f.picked && <span className="grid h-7 w-7 place-items-center bg-ink text-ivory" title="In the set"><Check className="h-3.5 w-3.5" /></span>}
                <button type="button" onClick={() => act(() => setFrames(p.id, [f.id], { starred: !f.starred }))} aria-pressed={f.starred} aria-label={f.starred ? "Unstar" : "Star"}
                  className={`grid h-7 w-7 place-items-center bg-ivory/90 ${f.starred ? "text-gold" : "text-taupe md:opacity-0 md:group-hover:opacity-100"}`}><Star className="h-3.5 w-3.5" fill={f.starred ? "currentColor" : "none"} /></button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* Bulk bar */}
      {sel.size > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-ink/20 bg-ink text-ivory lg:left-64">
          <div className="flex flex-wrap items-center gap-2 px-4 py-3 md:px-8">
            <span className="mr-2 text-sm tabular-nums">{sel.size} selected</span>
            <BarBtn onClick={() => act(() => setFrames(p.id, ids, { picked: true }), "Added to the set.")} disabled={pending}><Check className="h-4 w-4" />Add to set</BarBtn>
            <BarBtn onClick={() => act(() => setFrames(p.id, ids, { picked: false }), "Removed from the set.")} disabled={pending}><Undo2 className="h-4 w-4" />Remove from set</BarBtn>
            <BarBtn onClick={() => act(() => setFrames(p.id, ids, { starred: true }))} disabled={pending}><Star className="h-4 w-4" />Star</BarBtn>
            {view === "rejected"
              ? <BarBtn onClick={() => act(() => setFrames(p.id, ids, { rejected: false }))} disabled={pending}><Undo2 className="h-4 w-4" />Restore</BarBtn>
              : <BarBtn onClick={() => { act(() => setFrames(p.id, ids, { rejected: true })); setSel(new Set()); }} disabled={pending}><Ban className="h-4 w-4" />Reject</BarBtn>}
            <EnhanceMenu hasReplicate={hasReplicate} disabled={pending} onPick={(m) => act(() => enhanceFrames(p.id, ids, m))} dark />
            <a href={zipHref(`ids=${ids.join(",")}&version=best`)} className="flex min-h-10 items-center gap-2 px-3 text-[12px] uppercase tracking-[0.14em] hover:bg-ivory/10"><Download className="h-4 w-4" />ZIP</a>
            {canSave && <BarBtn onClick={() => setPanel("save")} disabled={pending}><FolderPlus className="h-4 w-4" />Save to library</BarBtn>}
          </div>
        </div>
      )}

      {panel === "save" && (
        <SaveDialog
          count={sel.size} enhancedCount={frames.filter((f) => sel.has(f.id) && f.enhFull).length} categories={categories} designs={designs} title={p.title} hasAreas={frames.some((f) => sel.has(f.id) && f.area)}
          pending={pending} onClose={() => setPanel(null)}
          onSave={(o) => act(async () => { const r = await saveToLibrary(p.id, ids, o); if (!r.error) { setPanel(null); setSel(new Set()); } return r; })}
        />
      )}

      {open && (
        <Lightbox
          frames={shown} id={open} onClose={() => setOpen(null)} onMove={setOpen} video={p.video} hasReplicate={hasReplicate} pending={pending} enhancing={enhancing}
          onAct={(fn) => act(fn)} projectId={p.id}
        />
      )}
    </div>
  );
}

function confirmDelete() {
  return window.confirm("Delete this extraction, its video and every extracted frame? Photos already saved to the library stay.");
}

function Title({ id, title }: { id: string; title: string }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(title);
  const [, start] = useTransition();
  if (!edit) return <h1 className="display mt-2 flex items-center gap-3 text-4xl md:text-5xl">{title}<button type="button" onClick={() => setEdit(true)} aria-label="Rename" className="grid h-9 w-9 place-items-center text-taupe hover:text-ink"><Pencil className="h-4 w-4" /></button></h1>;
  return (
    <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); start(async () => { await renameProject(id, v); setEdit(false); }); }}>
      <label htmlFor="rename" className="sr-only">Name</label>
      <input id="rename" autoFocus value={v} onChange={(e) => setV(e.target.value)} className="field font-display text-2xl" />
      <button className="btn-dark">Save</button><button type="button" onClick={() => setEdit(false)} className="btn-ghost">Cancel</button>
    </form>
  );
}

function Facts({ stats: s, frames }: { stats: StudioStats; frames: number }) {
  const items = [
    s.sampled && [s.sampled.toLocaleString(), "frames measured"],
    s.cropped && ["Trimmed", "black bars removed"],
    s.shots && [s.shots, "shots detected"],
    s.segments && [s.segments, "camera positions"],
    [frames, "full-resolution frames"],
    s.rejectedBlur !== undefined && [s.rejectedBlur, "set aside for blur"],
    s.rejectedDuplicate !== undefined && [s.rejectedDuplicate, "near-duplicates removed"],
    s.aiFrames && [s.aiFrames, "reviewed by Claude"],
  ].filter(Boolean) as [number | string, string][];
  return (
    <dl className="mt-6 flex flex-wrap border-l border-t border-line">
      {items.map(([n, l]) => (
        <div key={l} className="min-w-[9.5rem] flex-1 border-b border-r border-line bg-ivory px-4 py-3"><dt className="text-[11px] text-taupe">{l}</dt><dd className="font-display text-2xl tabular-nums">{n}</dd></div>
      ))}
    </dl>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-pressed={on} onClick={onClick} className={`min-h-9 shrink-0 border px-3 text-[12px] transition-colors ${on ? "border-ink bg-ink text-ivory" : "border-line bg-ivory hover:border-ink"}`}>{children}</button>;
}

function BarBtn({ children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...rest} className="flex min-h-10 items-center gap-2 px-3 text-[12px] uppercase tracking-[0.14em] hover:bg-ivory/10 disabled:opacity-50">{children}</button>;
}

function EnhanceMenu({ hasReplicate, disabled, onPick, dark, label = "Enhance" }: { hasReplicate: boolean; disabled: boolean; onPick: (m: EnhanceMethod) => void; dark?: boolean; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button type="button" disabled={disabled} aria-expanded={open} onClick={() => setOpen(!open)}
        className={dark ? "flex min-h-10 items-center gap-2 px-3 text-[12px] uppercase tracking-[0.14em] hover:bg-ivory/10 disabled:opacity-50" : "btn-light"}><Sparkles className="h-4 w-4" />{label}</button>
      {open && (
        <div className={`absolute z-50 w-80 border border-line bg-ivory p-1 text-ink shadow-xl ${dark ? "bottom-full mb-2" : "right-0 top-full mt-2"}`}>
          {(Object.entries(ENHANCE_METHODS) as [EnhanceMethod, (typeof ENHANCE_METHODS)[EnhanceMethod]][]).map(([k, m]) => {
            const off = !!m.needs && !hasReplicate;
            return (
              <button key={k} type="button" disabled={off} onClick={() => { setOpen(false); onPick(k); }} className="block w-full px-3 py-2.5 text-left hover:bg-sand disabled:cursor-not-allowed disabled:opacity-50">
                <span className="block text-sm">{m.label}</span>
                <span className="block text-xs text-taupe">{off ? "Add a Replicate token under Integrations to use this." : m.hint}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function RerunPanel({ p, hasClaude, disabled, onRun }: { p: Project; hasClaude: boolean; disabled: boolean; onRun: (s: StudioSettings) => void }) {
  const [s, setS] = useState(p.settings);
  return (
    <div className="mt-6 grid gap-6 border-t border-line pt-6 lg:grid-cols-[minmax(0,560px)_1fr]">
      <SettingsFields value={s} onChange={setS} hasClaude={hasClaude} />
      <div className="text-sm text-taupe">
        <p>Running again re-analyses the video with these settings and replaces the current frames. Stars and rejections are cleared. Photos you have already saved to the library are not affected.</p>
        <button type="button" disabled={disabled} onClick={() => onRun(s)} className="btn-dark mt-4"><RotateCw className="h-4 w-4" />Run extraction again</button>
        {disabled && <p className="mt-2 text-xs">Available when the current processing finishes.</p>}
      </div>
    </div>
  );
}

function SaveDialog({ count, enhancedCount, categories, designs, title, hasAreas, pending, onClose, onSave }: {
  count: number; enhancedCount: number; categories: { id: string; name: string }[]; designs: { id: string; title: string; category: string }[]; title: string; hasAreas: boolean; pending: boolean;
  onClose: () => void; onSave: (o: { mode: "new" | "existing" | "byArea"; categoryId?: string; designId?: string; title?: string; useEnhanced?: boolean }) => void;
}) {
  const [mode, setMode] = useState<"new" | "existing" | "byArea">(hasAreas ? "byArea" : "new");
  const [cat, setCat] = useState(categories[0]?.id ?? "");
  const [design, setDesign] = useState("");
  const [name, setName] = useState(title);
  const [useEnh, setUseEnh] = useState(true);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const groups = useMemo(() => {
    const m = new Map<string, { id: string; title: string }[]>();
    for (const d of designs) m.set(d.category, [...(m.get(d.category) ?? []), d]);
    return [...m.entries()];
  }, [designs]);
  return (
    <dialog ref={ref} onClose={onClose} className="m-auto w-[min(560px,calc(100vw-2rem))] border border-line bg-ivory p-0 text-ink backdrop:bg-ink/50" aria-labelledby="save-title">
      <form method="dialog" onSubmit={(e) => { e.preventDefault(); onSave({ mode, categoryId: cat, designId: design, title: name, useEnhanced: useEnh }); }} className="p-6">
        <h2 id="save-title" className="display text-3xl">Save {count} photo{count === 1 ? "" : "s"} to the library</h2>
        <fieldset className="mt-5 space-y-2">
          <legend className="sr-only">How to save</legend>
          {hasAreas && <Radio checked={mode === "byArea"} onChange={() => setMode("byArea")} label="One draft design per area" hint="Stage photos go to Backdrops, entrance photos to Guest Entrances, and so on." />}
          <Radio checked={mode === "new"} onChange={() => setMode("new")} label="One new draft design" hint="All selected photos in a single design." />
          <Radio checked={mode === "existing"} onChange={() => setMode("existing")} label="Add to an existing design" />
        </fieldset>
        {mode === "new" && (
          <div className="mt-4 grid gap-3">
            <div><label htmlFor="sv-name" className="label">Design name</label><input id="sv-name" value={name} onChange={(e) => setName(e.target.value)} className="field" required /></div>
            <div><label htmlFor="sv-cat" className="label">Category</label><select id="sv-cat" value={cat} onChange={(e) => setCat(e.target.value)} className="field">{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          </div>
        )}
        {mode === "existing" && (
          <div className="mt-4"><label htmlFor="sv-design" className="label">Design</label>
            <select id="sv-design" value={design} onChange={(e) => setDesign(e.target.value)} className="field" required>
              <option value="">Choose a design…</option>
              {groups.map(([g, ds]) => <optgroup key={g} label={g}>{ds.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}</optgroup>)}
            </select>
          </div>
        )}
        {mode === "byArea" && (
          <div className="mt-4"><label htmlFor="sv-cat2" className="label">Category for frames without a matching one</label><select id="sv-cat2" value={cat} onChange={(e) => setCat(e.target.value)} className="field">{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        )}
        {enhancedCount > 0 && (
          <label className="mt-4 flex items-start gap-3 text-sm"><input type="checkbox" checked={useEnh} onChange={(e) => setUseEnh(e.target.checked)} className="mt-1 h-4 w-4 accent-burgundy" />
            <span>Use the enhanced version where there is one<span className="block text-xs text-taupe">{enhancedCount} of the selected frames {enhancedCount === 1 ? "has" : "have"} been upscaled.</span></span></label>
        )}
        <p className="mt-4 text-xs text-taupe">New designs are saved as drafts so you can review them before they appear on the website.</p>
        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={() => ref.current?.close()} className="btn-ghost">Cancel</button>
          <button type="submit" disabled={pending} className="btn-dark">{pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderPlus className="h-4 w-4" />}Save</button>
        </div>
      </form>
    </dialog>
  );
}

function Radio({ checked, onChange, label, hint }: { checked: boolean; onChange: () => void; label: string; hint?: string }) {
  return (
    <label className={`flex cursor-pointer items-start gap-3 border px-4 py-3 transition-colors ${checked ? "border-ink" : "border-line hover:border-stone"}`}>
      <input type="radio" checked={checked} onChange={onChange} className="mt-1 accent-ink" />
      <span className="text-sm">{label}{hint && <span className="block text-xs text-taupe">{hint}</span>}</span>
    </label>
  );
}

function Lightbox({ frames, id, onClose, onMove, video, hasReplicate, pending, enhancing, onAct, projectId }: {
  frames: FrameView[]; id: string; onClose: () => void; onMove: (id: string) => void; video: string; hasReplicate: boolean; pending: boolean;
  enhancing: Map<string, { progress: number; message: string | null }>; onAct: (fn: () => Promise<StudioResult>) => void; projectId: string;
}) {
  const i = Math.max(0, frames.findIndex((f) => f.id === id));
  const f = frames[i];
  const [mode, setMode] = useState<"photo" | "compare" | "video">("photo");
  const ref = useRef<HTMLDialogElement>(null);
  const vid = useRef<HTMLVideoElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  useEffect(() => { if (mode === "compare" && !f?.enhFull) setMode("photo"); }, [f, mode]);
  const go = useCallback((d: number) => { const n = frames[i + d]; if (n) onMove(n.id); }, [frames, i, onMove]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === "VIDEO") return;
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [go]);
  useEffect(() => { if (mode === "video" && vid.current && f) vid.current.currentTime = f.t; }, [mode, f]);
  if (!f) return null;
  const enh = enhancing.get(f.id);
  const name = `frame-${fmtTime(f.t).replace(/[:.]/g, "-")}`;
  return (
    <dialog ref={ref} onClose={onClose} className="m-0 h-dvh max-h-none w-screen max-w-none bg-ink p-0 text-ivory backdrop:bg-ink" aria-label="Frame viewer">
      <div className="grid h-full lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="relative flex min-h-0 flex-col">
          <div className="flex items-center gap-1 border-b border-ivory/10 px-3 py-2">
            {(["photo", "compare", "video"] as const).map((m) => (
              <button key={m} type="button" disabled={m === "compare" && !f.enhFull} aria-pressed={mode === m} onClick={() => setMode(m)}
                className={`min-h-10 px-3 text-[12px] uppercase tracking-[0.14em] disabled:opacity-30 ${mode === m ? "bg-ivory text-ink" : "hover:bg-ivory/10"}`}>
                {m === "photo" ? "Photo" : m === "compare" ? "Before / after" : "In the video"}
              </button>
            ))}
            <span className="ml-auto text-xs tabular-nums text-ivory/60">{i + 1} / {frames.length}</span>
            <button type="button" onClick={() => ref.current?.close()} aria-label="Close" className="grid h-11 w-11 place-items-center hover:bg-ivory/10"><X className="h-5 w-5" /></button>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center p-3 md:p-6">
            {mode === "photo" && <img src={f.enhLg ?? f.lg} alt={f.caption ?? `Frame at ${fmtTime(f.t)}`} className="max-h-full max-w-full object-contain" />}
            {mode === "compare" && f.enhLg && f.ew && f.eh && Math.abs(f.ew / f.eh - f.w / f.h) > 0.02 && (
              <div className="grid h-full w-full items-center gap-3 md:grid-cols-2">
                <figure className="flex h-full min-h-0 flex-col justify-center"><img src={f.lg} alt="" className="max-h-[calc(100dvh-10rem)] w-full object-contain" /><figcaption className="mt-1 text-xs text-ivory/60">Video frame, as recorded</figcaption></figure>
                <figure className="flex h-full min-h-0 flex-col justify-center"><img src={f.enhLg} alt={f.caption ?? ""} className="max-h-[calc(100dvh-10rem)] w-full object-contain" /><figcaption className="mt-1 text-xs text-ivory/60">{ENHANCE_METHODS[f.method as EnhanceMethod]?.label}</figcaption></figure>
              </div>
            )}
            {mode === "compare" && f.enhLg && !(f.ew && f.eh && Math.abs(f.ew / f.eh - f.w / f.h) > 0.02) && <div className="w-full max-w-[min(100%,calc((100dvh-10rem)*1.78))]"><BeforeAfter before={f.lg} after={f.enhLg} beforeLabel="As recorded" afterLabel={ENHANCE_METHODS[f.method as EnhanceMethod]?.label ?? "Enhanced"} alt={f.caption ?? "Frame"} /></div>}
            {mode === "video" && (
              <div className="grid w-full gap-3 md:grid-cols-2">
                <figure><video ref={vid} src={video} controls muted playsInline preload="metadata" onLoadedMetadata={(e) => (e.currentTarget.currentTime = f.t)} className="w-full bg-black" /><figcaption className="mt-1 text-xs text-ivory/60">Source video at {fmtTime(f.t)}. Scrub to see the moments around it.</figcaption></figure>
                <figure><img src={f.md} alt="" className="w-full" /><figcaption className="mt-1 text-xs text-ivory/60">Extracted frame</figcaption></figure>
              </div>
            )}
            <button type="button" onClick={() => go(-1)} disabled={i === 0} aria-label="Previous frame" className="absolute left-2 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center bg-ink/60 hover:bg-ink disabled:opacity-0"><ChevronLeft className="h-6 w-6" /></button>
            <button type="button" onClick={() => go(1)} disabled={i === frames.length - 1} aria-label="Next frame" className="absolute right-2 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center bg-ink/60 hover:bg-ink disabled:opacity-0"><ChevronRight className="h-6 w-6" /></button>
          </div>
        </div>
        <aside className="overflow-y-auto border-t border-ivory/10 bg-[#24201d] p-5 lg:border-l lg:border-t-0">
          <p className="eyebrow text-[10px] text-gold">{f.area ? AREA_LABEL[f.area] : `Shot ${f.shot + 1}`}{f.shotType && ` · ${f.shotType}`}</p>
          <p className="mt-2 font-display text-2xl leading-snug">{f.caption ?? `Frame at ${fmtTime(f.t)}`}</p>
          {f.note && <p className="mt-2 text-xs text-ivory/60">Note: {f.note}</p>}
          <div className="mt-5 grid grid-cols-2 gap-2">
            <ActBtn on={f.picked} onClick={() => onAct(() => setFrames(projectId, [f.id], { picked: !f.picked }))} disabled={pending}><Check className="h-4 w-4" />{f.picked ? "In the set" : "Add to set"}</ActBtn>
            <ActBtn on={f.starred} onClick={() => onAct(() => setFrames(projectId, [f.id], { starred: !f.starred }))} disabled={pending}><Star className="h-4 w-4" fill={f.starred ? "currentColor" : "none"} />{f.starred ? "Starred" : "Star"}</ActBtn>
            <ActBtn on={f.rejected} onClick={() => onAct(() => setFrames(projectId, [f.id], { rejected: !f.rejected }))} disabled={pending}><Ban className="h-4 w-4" />{f.rejected ? "Rejected" : "Reject"}</ActBtn>
            <a href={`${f.enhFull ?? f.full}?download=${name}${f.enhFull ? "-" + f.method : ""}.jpg`} className="flex min-h-11 items-center justify-center gap-2 border border-ivory/20 text-[12px] hover:bg-ivory/10"><Download className="h-4 w-4" />Download</a>
          </div>
          <div className="mt-5 border-t border-ivory/10 pt-5">
            <p className="eyebrow text-[10px] text-ivory/60">Enhancement</p>
            {enh ? <p className="mt-2 flex items-center gap-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" />{enh.message ?? "Queued"} · {enh.progress}%</p>
              : f.enhFull ? (
                <div className="mt-2 text-sm">
                  <p>{ENHANCE_METHODS[f.method as EnhanceMethod]?.label}: {f.ew}×{f.eh}</p>
                  <div className="mt-2 flex gap-3 text-xs"><a className="underline" href={`${f.full}?download=${name}-original.jpg`}>Download original frame</a><button type="button" className="underline" onClick={() => onAct(() => removeEnhancement(projectId, f.id))}>Remove enhancement</button></div>
                </div>
              ) : <p className="mt-2 text-sm text-ivory/70">Original frame, as recorded.</p>}
            <div className="mt-3 [&_.btn-light]:border-ivory/40 [&_.btn-light]:text-ivory"><EnhanceMenu hasReplicate={hasReplicate} disabled={pending || !!enh} onPick={(m) => onAct(() => enhanceFrames(projectId, [f.id], m))} /></div>
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-ivory/10 pt-5 text-sm">
            <Fact k="Time in video" v={fmtTime(f.t)} />
            <Fact k="Resolution" v={`${f.w}×${f.h}`} />
            <Fact k="Sharpness" v={f.sharpness.toFixed(2)} />
            <Fact k="Brightness" v={`${Math.round((f.exposure / 255) * 100)}%`} />
            <Fact k="Image quality" v={`${pctScore(f.tech)} / 100`} />
            <Fact k="AI judgement" v={f.ai === null ? "Not reviewed" : `${pctScore(f.ai)} / 100`} />
          </dl>
          {f.palette.length > 0 && <div className="mt-5 flex gap-1">{f.palette.map((c) => <span key={c} title={c} className="h-6 flex-1" style={{ background: c }} />)}</div>}
          {f.tags.length > 0 && <p className="mt-4 flex flex-wrap gap-1">{f.tags.map((t) => <span key={t} className="border border-ivory/20 px-2 py-0.5 text-[11px]">{t}</span>)}</p>}
          {f.saved && <p className="mt-5 text-xs"><Link href={`/admin/designs/${f.saved}`} className="underline">Saved in the library</Link></p>}
        </aside>
      </div>
    </dialog>
  );
}

function ActBtn({ on, children, ...rest }: { on: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" aria-pressed={on} {...rest} className={`flex min-h-11 items-center justify-center gap-2 border text-[12px] transition-colors disabled:opacity-50 ${on ? "border-ivory bg-ivory text-ink" : "border-ivory/20 hover:bg-ivory/10"}`}>{children}</button>;
}

function Fact({ k, v }: { k: string; v: string }) {
  return <div><dt className="text-[11px] text-ivory/50">{k}</dt><dd className="tabular-nums">{v}</dd></div>;
}
