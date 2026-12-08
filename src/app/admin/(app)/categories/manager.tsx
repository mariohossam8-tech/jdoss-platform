"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { ArrowUp, ArrowDown, Pencil, Trash2, Plus } from "lucide-react";
import { createCategory, deleteCategory, reorderCategories, updateCategory } from "../../actions";

type C = { id: string; name: string; description: string; count: number; slug: string };

export function CategoryManager({ library, title, items: initial, all }: { library: "WEDDING" | "CORPORATE"; title: string; items: C[]; all: { id: string; name: string; library: string }[] }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [moveTo, setMoveTo] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => setItems(initial), [initial]);
  const run = (fn: () => Promise<{ error?: string }>, after?: () => void) => start(async () => { const r = await fn(); setErr(r.error ?? null); if (!r.error) after?.(); router.refresh(); });
  const move = (i: number, d: number) => {
    const n = [...items]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); setItems(n);
    run(() => reorderCategories(n.map((c) => c.id)));
  };
  return (
    <section className={`border border-line bg-ivory ${pending ? "opacity-70" : ""}`} aria-labelledby={`h-${library}`}>
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2 id={`h-${library}`} className="font-display text-2xl">{title}</h2>
        <span className="text-xs text-taupe">{items.length} categories</span>
      </div>
      {err && <p role="alert" className="bg-danger/5 px-5 py-2 text-sm text-danger">{err}</p>}
      <ol className="divide-y divide-line">
        {items.map((c, i) => (
          <li key={c.id} className="px-5 py-3">
            {editing === c.id ? (
              <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); run(() => updateCategory(c.id, String(f.get("name")), String(f.get("description"))), () => setEditing(null)); }}>
                <label className="sr-only" htmlFor={`n-${c.id}`}>Name</label>
                <input id={`n-${c.id}`} name="name" defaultValue={c.name} className="field py-2" autoFocus />
                <label className="sr-only" htmlFor={`d-${c.id}`}>Description</label>
                <textarea id={`d-${c.id}`} name="description" defaultValue={c.description} rows={2} className="field py-2 text-sm" placeholder="Short description shown on the website" />
                <div className="flex gap-2"><button className="btn-dark min-h-9">Save</button><button type="button" className="btn-ghost min-h-9" onClick={() => setEditing(null)}>Cancel</button></div>
              </form>
            ) : deleting === c.id ? (
              <div className="space-y-2 text-sm">
                <p>Delete <strong>{c.name}</strong>?{c.count > 0 && ` Its ${c.count} designs need a new home first.`}</p>
                {c.count > 0 && (
                  <select value={moveTo} onChange={(e) => setMoveTo(e.target.value)} className="field py-2" aria-label="Move designs to">
                    <option value="">Move designs to…</option>
                    {all.filter((x) => x.id !== c.id).map((x) => <option key={x.id} value={x.id}>{x.library === "WEDDING" ? "Wedding" : "Corporate"} · {x.name}</option>)}
                  </select>
                )}
                <div className="flex gap-2">
                  <button type="button" className="btn-danger min-h-9" disabled={c.count > 0 && !moveTo} onClick={() => run(() => deleteCategory(c.id, moveTo || undefined), () => { setDeleting(null); setMoveTo(""); })}>Delete category</button>
                  <button type="button" className="btn-ghost min-h-9" onClick={() => setDeleting(null)}>Cancel</button>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <span className="w-6 font-display text-sm italic text-oxblood">{String(i + 1).padStart(2, "0")}</span>
                <div className="min-w-0 flex-1">
                  <Link href={`/admin/designs?library=${library}&category=${c.id}`} className="block truncate hover:text-oxblood">{c.name}</Link>
                  <p className="truncate text-xs text-taupe">{c.count} designs{c.description ? ` · ${c.description}` : ""}</p>
                </div>
                <div className="flex shrink-0">
                  <Btn label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></Btn>
                  <Btn label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></Btn>
                  <Btn label={`Rename ${c.name}`} onClick={() => setEditing(c.id)}><Pencil className="h-4 w-4" /></Btn>
                  <Btn label={`Delete ${c.name}`} onClick={() => setDeleting(c.id)}><Trash2 className="h-4 w-4" /></Btn>
                </div>
              </div>
            )}
          </li>
        ))}
      </ol>
      <form className="flex gap-2 border-t border-line p-5" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; const f = new FormData(form); run(() => createCategory(library, String(f.get("name"))), () => form.reset()); }}>
        <label className="sr-only" htmlFor={`new-${library}`}>New category name</label>
        <input id={`new-${library}`} name="name" placeholder="New category name" className="field py-2" required />
        <button className="btn-dark shrink-0"><Plus className="h-4 w-4" /> Add</button>
      </form>
    </section>
  );
}

function Btn({ label, onClick, children, disabled }: { label: string; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return <button type="button" title={label} aria-label={label} onClick={onClick} disabled={disabled} className="grid h-9 w-9 place-items-center hover:bg-sand disabled:opacity-25">{children}</button>;
}
