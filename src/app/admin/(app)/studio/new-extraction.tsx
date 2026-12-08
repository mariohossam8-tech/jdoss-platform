"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { UploadCloud, Film, X } from "lucide-react";
import { AREAS, DEFAULT_SETTINGS, THOROUGHNESS, type StudioSettings, type Thoroughness } from "@/lib/video-studio";

const ACCEPT = "video/mp4,video/quicktime,video/webm,video/x-matroska,.mp4,.mov,.webm,.mkv";

export function SettingsFields({ value, onChange, hasClaude, compact = false }: { value: StudioSettings; onChange: (s: StudioSettings) => void; hasClaude: boolean; compact?: boolean }) {
  const set = <K extends keyof StudioSettings>(k: K, v: StudioSettings[K]) => onChange({ ...value, [k]: v });
  return (
    <div className="space-y-5">
      <div>
        <label htmlFor="count" className="label">Number of photographs: <span className="text-ink tabular-nums">{value.targetCount}</span></label>
        <input id="count" type="range" min={4} max={80} step={2} value={value.targetCount} onChange={(e) => set("targetCount", +e.target.value)} className="w-full accent-burgundy" />
      </div>
      <fieldset>
        <legend className="label">Analysis depth</legend>
        <div className="grid grid-cols-3 border border-line">
          {(Object.keys(THOROUGHNESS) as Thoroughness[]).map((k) => (
            <label key={k} className={`flex min-h-11 cursor-pointer items-center justify-center text-[12px] transition-colors ${value.thoroughness === k ? "bg-ink text-ivory" : "hover:bg-sand"}`}>
              <input type="radio" name="thoroughness" value={k} checked={value.thoroughness === k} onChange={() => set("thoroughness", k)} className="sr-only" />{THOROUGHNESS[k].label}
            </label>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-taupe">{THOROUGHNESS[value.thoroughness].hint}</p>
      </fieldset>
      {!compact && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="from" className="label">Start at (sec)</label>
            <input id="from" type="number" min={0} step={1} inputMode="numeric" placeholder="Beginning" value={value.from ?? ""} onChange={(e) => set("from", e.target.value === "" ? null : +e.target.value)} className="field" />
          </div>
          <div>
            <label htmlFor="to" className="label">Stop at (sec)</label>
            <input id="to" type="number" min={0} step={1} inputMode="numeric" placeholder="End" value={value.to ?? ""} onChange={(e) => set("to", e.target.value === "" ? null : +e.target.value)} className="field" />
          </div>
        </div>
      )}
      <div>
        <label htmlFor="gap" className="label">Minimum gap within a shot: <span className="text-ink tabular-nums">{value.minGapSec.toFixed(1)}s</span></label>
        <input id="gap" type="range" min={0.5} max={6} step={0.5} value={value.minGapSec} onChange={(e) => set("minGapSec", +e.target.value)} className="w-full accent-burgundy" />
        <p className="mt-1 text-xs text-taupe">Lower keeps more angles of the same installation; higher favours variety.</p>
      </div>
      <fieldset>
        <legend className="label">Favour these areas (optional)</legend>
        <div className="flex flex-wrap gap-1.5">
          {AREAS.filter((a) => a.key !== "people").map((a) => {
            const on = value.focus.includes(a.key);
            return (
              <button type="button" key={a.key} aria-pressed={on} onClick={() => set("focus", on ? value.focus.filter((f) => f !== a.key) : [...value.focus, a.key])}
                className={`min-h-9 border px-2.5 text-[12px] transition-colors ${on ? "border-ink bg-ink text-ivory" : "border-line hover:border-ink"}`}>{a.label}</button>
            );
          })}
        </div>
      </fieldset>
      <div>
        <label htmlFor="autofix" className="label">Fix the chosen photos automatically</label>
        <select id="autofix" value={value.autoFix} onChange={(e) => set("autoFix", e.target.value as StudioSettings["autoFix"])} className="field">
          <option value="pro-local">Studio finish: remove logos, reframe, fix, upscale, cinematic grade (free)</option>
          <option value="pro-render">Pro render with generative AI (paid, Replicate)</option>
          <option value="autofix">Fix light &amp; clarity only (included)</option>
          <option value="ai-deblur">AI deblur + light fix (Replicate)</option>
          <option value="ai-restore">AI full restore: deblur, upscale 2×, light (Replicate)</option>
          <option value="off">Off: keep frames exactly as recorded</option>
        </select>
        <p className="mt-1.5 text-xs text-taupe">Originals are always kept; you can compare before and after for every photo. Paid AI options use the free Studio finish until a Replicate token is added.</p>
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" checked={value.aiCurate && hasClaude} disabled={!hasClaude} onChange={(e) => set("aiCurate", e.target.checked)} className="mt-1 h-4 w-4 accent-burgundy" />
        <span>Review frames with Claude<span className="block text-xs text-taupe">{hasClaude ? "Recognises each area and shot type, writes captions, and judges composition." : "Add an Anthropic key under Integrations to turn this on. Frames are ranked on image quality meanwhile."}</span></span>
      </label>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" checked={value.preferDecor} onChange={(e) => set("preferDecor", e.target.checked)} className="mt-1 h-4 w-4 accent-burgundy" />
        <span>Prefer design over people<span className="block text-xs text-taupe">Leaves out frames where guests fill the picture.</span></span>
      </label>
    </div>
  );
}

export function NewExtraction({ hasClaude }: { hasClaude: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [library, setLibrary] = useState<"WEDDING" | "CORPORATE">("WEDDING");
  const [settings, setSettings] = useState<StudioSettings>({ ...DEFAULT_SETTINGS, aiCurate: hasClaude });
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  const choose = (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith("video/") && !/\.(mp4|mov|webm|mkv)$/i.test(f.name)) return setError(`“${f.name}” is not a video file.`);
    setError(null); setFile(f);
    if (!title) setTitle(f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "));
  };

  const start = () => {
    if (!file) return;
    setError(null); setProgress(0);
    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;
    xhr.open("POST", "/api/upload");
    xhr.setRequestHeader("Content-Type", file.type || "video/mp4");
    xhr.setRequestHeader("x-filename", encodeURIComponent(file.name));
    xhr.setRequestHeader("x-studio", "1");
    xhr.setRequestHeader("x-studio-settings", encodeURIComponent(JSON.stringify({ ...settings, title, library })));
    xhr.upload.onprogress = (e) => e.lengthComputable && setProgress(e.loaded / e.total);
    xhr.onload = () => {
      let body: { project?: { id: string }; error?: string } = {};
      try { body = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status < 300 && body.project) router.push(`/admin/studio/${body.project.id}`);
      else { setProgress(null); setError(body.error || `Upload failed (${xhr.status}). Please retry.`); }
    };
    xhr.onerror = () => { setProgress(null); setError("The connection dropped during upload. Please retry."); };
    xhr.onabort = () => setProgress(null);
    xhr.send(file);
  };

  const uploading = progress !== null;
  const mb = file ? file.size / 1024 / 1024 : 0;
  return (
    <section aria-labelledby="new" className="border border-line bg-ivory p-5 md:p-6">
      <h2 id="new" className="display text-3xl">New extraction</h2>
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); choose(e.dataTransfer.files[0]); }}
        className={`mt-5 border border-dashed transition-colors ${over ? "border-ink bg-sand" : "border-line bg-paper"}`}
      >
        {file ? (
          <div className="flex items-center gap-3 p-4">
            <Film className="h-5 w-5 shrink-0 text-oxblood" strokeWidth={1.4} />
            <div className="min-w-0 flex-1"><p className="truncate text-sm">{file.name}</p><p className="text-xs text-taupe">{mb > 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(0)} MB`}</p></div>
            {!uploading && <button type="button" onClick={() => setFile(null)} aria-label="Remove video" className="grid h-11 w-11 place-items-center hover:bg-sand"><X className="h-4 w-4" /></button>}
          </div>
        ) : (
          <button type="button" onClick={() => input.current?.click()} className="flex w-full flex-col items-center gap-2 px-4 py-10 text-center">
            <UploadCloud className="h-7 w-7 text-taupe" strokeWidth={1.2} />
            <span className="text-sm">Drop an event video here, or <span className="underline">choose a file</span></span>
            <span className="text-xs text-taupe">MP4, MOV, WebM or MKV, up to 8 GB. Original camera files give the best photographs.</span>
          </button>
        )}
        <input ref={input} type="file" accept={ACCEPT} className="sr-only" onChange={(e) => choose(e.target.files?.[0])} />
      </div>

      <div className="mt-5 grid grid-cols-[1fr_auto] gap-3">
        <div>
          <label htmlFor="title" className="label">Name</label>
          <input id="title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Nour & Karim, Four Seasons" className="field" />
        </div>
        <div>
          <label htmlFor="lib" className="label">Library</label>
          <select id="lib" value={library} onChange={(e) => setLibrary(e.target.value as "WEDDING")} className="field"><option value="WEDDING">Wedding</option><option value="CORPORATE">Corporate</option></select>
        </div>
      </div>
      <details className="mt-5 border-t border-line pt-4">
        <summary className="cursor-pointer text-[12px] font-medium uppercase tracking-[0.18em]">Extraction settings</summary>
        <div className="mt-4"><SettingsFields value={settings} onChange={setSettings} hasClaude={hasClaude} /></div>
      </details>

      {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}
      {uploading ? (
        <div className="mt-5" aria-live="polite">
          <div className="flex justify-between text-xs"><span>{progress! < 1 ? "Uploading" : "Saving and queueing"}</span><span className="tabular-nums">{Math.round(progress! * 100)}%</span></div>
          <div className="mt-1.5 h-1 bg-sand"><div className="h-full bg-ink transition-[width]" style={{ width: `${progress! * 100}%` }} /></div>
          {progress! < 1 && <button type="button" onClick={() => xhrRef.current?.abort()} className="btn-ghost mt-3 w-full">Cancel upload</button>}
        </div>
      ) : (
        <button type="button" onClick={start} disabled={!file} className="btn-dark mt-6 w-full">Upload and analyse</button>
      )}
    </section>
  );
}
