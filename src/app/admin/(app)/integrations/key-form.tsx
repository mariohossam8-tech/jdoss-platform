"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { removeIntegration, saveIntegration, testIntegration } from "../../actions";
import type { IntegrationKey } from "@/lib/secrets";

export function KeyForm({ k, configured }: { k: IntegrationKey; configured: boolean }) {
  const router = useRouter();
  const [v, setV] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ error?: string; message?: string }>) => start(async () => { const r = await fn(); setMsg(r.error ? { ok: false, t: r.error } : { ok: true, t: r.message ?? "Done." }); router.refresh(); });
  return (
    <div className="mt-4 space-y-3">
      <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); run(async () => { const r = await saveIntegration(k, v); if (!r.error) setV(""); return r; }); }}>
        <label htmlFor={`k-${k}`} className="sr-only">API key</label>
        <input id={`k-${k}`} type="password" autoComplete="off" value={v} onChange={(e) => setV(e.target.value)} placeholder={configured ? "Paste a new key to replace" : "Paste API key"} className="field font-mono text-sm" />
        <button className="btn-dark shrink-0" disabled={pending || !v}>Save key</button>
      </form>
      {configured && (
        <div className="flex gap-4 text-sm">
          <button type="button" className="underline" disabled={pending} onClick={() => run(() => testIntegration(k))}>Test connection</button>
          <button type="button" className="text-danger underline" disabled={pending} onClick={() => window.confirm("Remove this key? AI features that use it will stop.") && run(() => removeIntegration(k))}>Remove</button>
        </div>
      )}
      {msg && <p role="status" className={`text-sm ${msg.ok ? "text-success" : "text-danger"}`}>{msg.t}</p>}
    </div>
  );
}
