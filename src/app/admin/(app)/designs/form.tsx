"use client";
import { useActionState, useState, startTransition } from "react";
import type { Result } from "../../actions";

type Cat = { id: string; name: string; library: string };
export type DesignValues = {
  title?: string; categoryId?: string; eventName?: string | null; description?: string | null; materials?: string | null; productionNotes?: string | null;
  dimensions?: string | null; notes?: string | null; style?: string | null; theme?: string | null; eventType?: string | null; productionType?: string | null;
  setting?: string | null; year?: number | null; status?: string; tags?: string[]; palette?: string[];
};

export function DesignForm({ action, values = {}, categories, suggestions, submitLabel = "Save changes", canEdit = true }: {
  action: (s: Result, fd: FormData) => Promise<Result>; values?: DesignValues; categories: Cat[]; submitLabel?: string; canEdit?: boolean;
  suggestions: Record<"style" | "theme" | "eventType" | "productionType", string[]>;
}) {
  const [state, formAction, pending] = useActionState<Result, FormData>(action, {});
  const [palette, setPalette] = useState<string[]>(values.palette ?? []);
  const [hex, setHex] = useState("#");
  const err = (k: string) => state.errors?.[k] && <p id={`${k}-err`} className="mt-1 text-sm text-danger">{state.errors[k]}</p>;
  const addHex = () => {
    const h = hex.trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(h) && !palette.includes(h)) setPalette([...palette, h]);
    setHex("#");
  };
  const text = (name: keyof DesignValues, label: string, opts: { list?: string[]; placeholder?: string; type?: string } = {}) => (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input id={name} name={name} type={opts.type ?? "text"} defaultValue={(values[name] as string | number | null | undefined) ?? ""} list={opts.list ? `${name}-list` : undefined} placeholder={opts.placeholder} className="field" aria-invalid={!!state.errors?.[name]} aria-describedby={`${name}-err`} disabled={!canEdit} />
      {opts.list && <datalist id={`${name}-list`}>{opts.list.map((v) => <option key={v} value={v} />)}</datalist>}
      {err(name)}
    </div>
  );
  const area = (name: keyof DesignValues, label: string, rows = 4, hint?: string) => (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <textarea id={name} name={name} rows={rows} defaultValue={(values[name] as string | null | undefined) ?? ""} className="field" disabled={!canEdit} aria-describedby={hint ? `${name}-hint` : undefined} />
      {hint && <p id={`${name}-hint`} className="mt-1 text-xs text-taupe">{hint}</p>}
    </div>
  );

  return (
    <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => formAction(fd)); }} className="space-y-8">
      <fieldset className="grid gap-5 md:grid-cols-2" disabled={!canEdit}>
        <legend className="eyebrow mb-4 text-[10px] text-oxblood">Essentials</legend>
        <div className="md:col-span-2">{text("title", "Design name")}</div>
        <div>
          <label className="label" htmlFor="categoryId">Category</label>
          <select id="categoryId" name="categoryId" defaultValue={values.categoryId ?? ""} className="field" aria-invalid={!!state.errors?.categoryId} aria-describedby="categoryId-err">
            <option value="" disabled>Choose…</option>
            {["WEDDING", "CORPORATE"].map((lib) => (
              <optgroup key={lib} label={lib === "WEDDING" ? "Wedding library" : "Corporate library"}>
                {categories.filter((c) => c.library === lib).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </optgroup>
            ))}
          </select>
          {err("categoryId")}
        </div>
        <div>
          <label className="label" htmlFor="status">Visibility</label>
          <select id="status" name="status" defaultValue={values.status ?? "DRAFT"} className="field">
            <option value="PUBLISHED">Published: visible on the website</option>
            <option value="DRAFT">Draft: team only</option>
            <option value="ARCHIVED">Archived: hidden, kept for reference</option>
          </select>
        </div>
        {text("eventName", "Event name", { placeholder: "e.g. Nour & Karim, Amalfi" })}
        {text("year", "Year", { placeholder: "2026" })}
        <div className="md:col-span-2">{area("description", "Description", 5, "Shown on the website.")}</div>
      </fieldset>

      <fieldset className="grid gap-5 md:grid-cols-2" disabled={!canEdit}>
        <legend className="eyebrow mb-4 text-[10px] text-oxblood">Classification · powers the website filters</legend>
        {text("style", "Style", { list: suggestions.style, placeholder: "Contemporary Luxury" })}
        {text("theme", "Theme", { list: suggestions.theme, placeholder: "Romantic Garden" })}
        {text("eventType", "Event type", { list: suggestions.eventType, placeholder: "Wedding" })}
        {text("productionType", "Production type", { list: suggestions.productionType, placeholder: "Custom fabrication" })}
        <div>
          <label className="label" htmlFor="setting">Indoor / outdoor</label>
          <select id="setting" name="setting" defaultValue={values.setting ?? ""} className="field">
            <option value="">Not set</option><option value="INDOOR">Indoor</option><option value="OUTDOOR">Outdoor</option><option value="BOTH">Indoor &amp; outdoor</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="tags">Tags</label>
          <input id="tags" name="tags" defaultValue={(values.tags ?? []).join(", ")} className="field" placeholder="drapery, burgundy, arch" />
          <p className="mt-1 text-xs text-taupe">Separate with commas.</p>
        </div>
        <div className="md:col-span-2">
          <p className="label">Colour palette</p>
          <input type="hidden" name="palette" value={palette.join(",")} />
          <div className="flex flex-wrap items-center gap-2">
            {palette.map((h) => (
              <span key={h} className="group flex items-center gap-2 border border-line bg-paper py-1 pl-1 pr-2 text-xs">
                <span className="h-7 w-7 border border-ink/10" style={{ background: h }} />
                <span className="font-mono uppercase">{h}</span>
                {canEdit && <button type="button" onClick={() => setPalette(palette.filter((x) => x !== h))} aria-label={`Remove ${h}`} className="px-1 text-taupe hover:text-danger">×</button>}
              </span>
            ))}
            {canEdit && (
              <span className="flex items-center gap-1">
                <input type="color" value={/^#[0-9a-f]{6}$/i.test(hex) ? hex : "#6e1d2a"} onChange={(e) => setHex(e.target.value)} aria-label="Pick a colour" className="h-9 w-9 cursor-pointer border border-line bg-paper p-0.5" />
                <label htmlFor="hex" className="sr-only">HEX colour</label>
                <input id="hex" value={hex} onChange={(e) => setHex(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addHex(); } }} className="field w-28 py-1.5 font-mono text-sm" />
                <button type="button" onClick={addHex} className="btn-ghost min-h-9 px-3">Add</button>
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-taupe">Extracted automatically from the first photo. Use “Palette from this image” on any photo to replace it.</p>
        </div>
      </fieldset>

      <fieldset className="grid gap-5 md:grid-cols-2" disabled={!canEdit}>
        <legend className="eyebrow mb-4 text-[10px] text-oxblood">Production · visible to the team only</legend>
        {area("materials", "Materials", 3, "Shown on the website.")}
        {area("dimensions", "Dimensions", 3)}
        {area("productionNotes", "Production & installation notes", 4)}
        {area("notes", "Internal notes", 4)}
      </fieldset>

      {canEdit && (
        <div className="sticky bottom-0 -mx-6 flex items-center gap-4 border-t border-line bg-ivory/95 px-6 py-4 backdrop-blur md:-mx-8 md:px-8">
          <button className="btn-dark" disabled={pending}>{pending ? "Saving…" : submitLabel}</button>
          <span role="status" className={`text-sm ${state.error ? "text-danger" : "text-success"}`}>{state.error ?? (state.ok ? state.message : "")}</span>
          {state.errors && <span role="alert" className="text-sm text-danger">Please check the highlighted fields.</span>}
        </div>
      )}
    </form>
  );
}
