"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Sparkles, RotateCw } from "lucide-react";
import { applySuggestions, queueAutotag, retryJob } from "../../../actions";

type Job = { id: string; status: string; message: string | null; error: string | null; progress: number; result: Record<string, unknown> | null } | null;
const FIELDS = [["title", "Name"], ["description", "Description"], ["style", "Style"], ["theme", "Theme"], ["materials", "Materials"], ["setting", "Indoor / outdoor"], ["tags", "Tags (added)"]] as const;

export function AiPanel({ designId, job, keyConfigured }: { designId: string; job: Job; keyConfigured: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [pick, setPick] = useState<Set<string>>(new Set(["style", "theme", "materials", "setting", "tags"]));
  const live = job && (job.status === "QUEUED" || job.status === "RUNNING");
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => router.refresh(), 2500);
    return () => clearInterval(t);
  }, [live, router]);
  const run = (fn: () => Promise<{ error?: string; message?: string }>) => start(async () => { const r = await fn(); setMsg(r.error ?? r.message ?? null); router.refresh(); });
  const s = job?.status === "SUCCEEDED" ? job.result : null;

  return (
    <div className="space-y-4 text-sm">
      <p className="text-taupe">Claude looks at the photos and suggests a name, description, style, theme, materials and tags. Nothing changes until you apply it.</p>
      {!keyConfigured && <p className="border border-gold/40 bg-gold/10 px-3 py-2 text-xs">Add an Anthropic key under Integrations to enable this. Jobs queued now will fail with a clear message and can be retried after.</p>}
      <button type="button" className="btn-light w-full" disabled={pending || !!live} onClick={() => run(() => queueAutotag(designId))}>
        <Sparkles className="h-4 w-4" strokeWidth={1.4} /> {live ? "Analysing…" : s ? "Analyse again" : "Analyse with AI"}
      </button>
      {live && (
        <div role="status">
          <p className="text-xs text-taupe">{job!.message ?? "Waiting for the worker…"}</p>
          <div className="mt-1 h-0.5 bg-sand"><div className="h-full bg-ink transition-[width]" style={{ width: `${Math.max(5, job!.progress)}%` }} /></div>
        </div>
      )}
      {job?.status === "FAILED" && (
        <div className="border border-danger/30 bg-danger/5 p-3 text-xs text-danger">
          <p>{job.error}</p>
          <button type="button" className="mt-2 flex items-center gap-1 underline" onClick={() => run(() => retryJob(job.id))}><RotateCw className="h-3 w-3" /> Retry</button>
        </div>
      )}
      {s && (
        <div className="border border-line">
          <ul className="divide-y divide-line">
            {FIELDS.filter(([k]) => s[k] !== undefined && s[k] !== null && s[k] !== "").map(([k, l]) => (
              <li key={k} className="flex gap-3 p-3">
                <input type="checkbox" id={`sg-${k}`} checked={pick.has(k)} onChange={() => setPick((p) => { const n = new Set(p); if (n.has(k)) n.delete(k); else n.add(k); return n; })} className="mt-1 accent-ink" />
                <label htmlFor={`sg-${k}`} className="min-w-0 flex-1">
                  <span className="label mb-0.5">{l}</span>
                  <span className="block break-words">{Array.isArray(s[k]) ? (s[k] as string[]).join(", ") : String(s[k])}</span>
                </label>
              </li>
            ))}
          </ul>
          <div className="border-t border-line p-3">
            <button type="button" className="btn-dark w-full" disabled={pending || pick.size === 0} onClick={() => run(() => applySuggestions(designId, job!.id, [...pick]))}>Apply selected</button>
          </div>
        </div>
      )}
      {msg && <p role="status" className="text-xs text-taupe">{msg}</p>}
    </div>
  );
}
