"use client";
import { useState, useTransition } from "react";
import { saveCollection } from "../../actions";

export function NewCollection({ id, values }: { id?: string; values?: { name: string; description: string | null; isPublic: boolean; library: string | null } }) {
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); start(async () => { const r = await saveCollection(id ?? null, fd); setMsg(r.error ? { ok: false, t: r.error } : { ok: true, t: r.message ?? "Saved." }); }); }}>
      <div><label className="label" htmlFor="c-name">Name</label><input id="c-name" name="name" defaultValue={values?.name} className="field" required /></div>
      <div><label className="label" htmlFor="c-desc">Description</label><textarea id="c-desc" name="description" rows={3} defaultValue={values?.description ?? ""} className="field" /></div>
      <div>
        <label className="label" htmlFor="c-lib">Library</label>
        <select id="c-lib" name="library" defaultValue={values?.library ?? ""} className="field"><option value="">Both</option><option value="WEDDING">Wedding</option><option value="CORPORATE">Corporate</option></select>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isPublic" defaultChecked={values?.isPublic ?? true} className="h-4 w-4 accent-ink" /> Show on the website portfolio</label>
      <button className="btn-dark w-full" disabled={pending}>{pending ? "Saving…" : id ? "Save" : "Create collection"}</button>
      {msg && <p role="status" className={`text-sm ${msg.ok ? "text-success" : "text-danger"}`}>{msg.t}</p>}
      {!id && <p className="text-xs text-taupe">Add designs from the library: select them and choose “Add to collection”.</p>}
    </form>
  );
}
