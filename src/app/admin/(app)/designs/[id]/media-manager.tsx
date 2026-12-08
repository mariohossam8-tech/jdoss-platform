"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { UploadCloud, Star, Trash2, RefreshCw, ChevronLeft, ChevronRight, Palette, GripVertical, RotateCw, Film } from "lucide-react";
import { deleteMedia, reorderMedia, replaceMedia, setCover, setMediaRole, paletteFromMedia } from "../../../actions";

export type MediaItem = { id: string; kind: "IMAGE" | "VIDEO"; role: string; thumb: string | null; name: string | null; width: number | null; height: number | null; size: number; palette: string[]; processing: boolean };
type Up = { id: string; file: File; progress: number; status: "queued" | "uploading" | "done" | "error"; error?: string; replaceId?: string };

const ROLES = [["GALLERY", "Gallery"], ["REFERENCE", "Reference (team)"], ["BEFORE", "Before"], ["AFTER", "After"]] as const;
const ACCEPT = "image/jpeg,image/png,image/webp,image/avif,image/heic,image/tiff,video/mp4,video/quicktime,video/webm,video/x-matroska";

function uploadFile(file: File, designId: string, role: string, onProgress: (p: number) => void) {
  return new Promise<{ id: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/upload");
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.setRequestHeader("x-filename", encodeURIComponent(file.name));
    xhr.setRequestHeader("x-design-id", designId);
    xhr.setRequestHeader("x-media-role", role);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      let body: { media?: { id: string }; error?: string } = {};
      try { body = JSON.parse(xhr.responseText); } catch {}
      if (xhr.status >= 200 && xhr.status < 300 && body.media) resolve(body.media);
      else reject(new Error(body.error || `Upload failed (${xhr.status}).`));
    };
    xhr.onerror = () => reject(new Error("Network error. Check the connection and retry."));
    xhr.send(file);
  });
}

export function MediaManager({ designId, items: initial, coverId, canEdit }: { designId: string; items: MediaItem[]; coverId: string | null; canEdit: boolean }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [ups, setUps] = useState<Up[]>([]);
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [role, setRole] = useState("GALLERY");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const replaceTarget = useRef<string | null>(null);
  useEffect(() => setItems(initial), [initial]);

  // poll while videos are processing
  useEffect(() => {
    if (!items.some((i) => i.processing)) return;
    const t = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(t);
  }, [items, router]);

  const patch = (id: string, p: Partial<Up>) => setUps((u) => u.map((x) => (x.id === id ? { ...x, ...p } : x)));

  const runQueue = useCallback(async (queue: Up[]) => {
    const work = [...queue];
    const worker = async () => {
      while (work.length) {
        const u = work.shift()!;
        patch(u.id, { status: "uploading", progress: 0, error: undefined });
        try {
          const m = await uploadFile(u.file, designId, role, (p) => patch(u.id, { progress: p }));
          if (u.replaceId) await replaceMedia(u.replaceId, m.id);
          patch(u.id, { status: "done", progress: 1 });
        } catch (e) {
          patch(u.id, { status: "error", error: (e as Error).message });
        }
      }
    };
    await Promise.all([worker(), worker()]);
    router.refresh();
    setTimeout(() => setUps((u) => u.filter((x) => x.status !== "done")), 2500);
  }, [designId, role, router]);

  const add = (files: FileList | File[], replaceId?: string) => {
    const list = [...files].map((file) => ({ id: crypto.randomUUID(), file, progress: 0, status: "queued" as const, replaceId }));
    if (!list.length) return;
    setUps((u) => [...u, ...list]);
    runQueue(list);
  };

  const act = (fn: () => Promise<{ error?: string } | unknown>, ok?: string) =>
    start(async () => {
      const r = (await fn()) as { error?: string } | undefined;
      setMsg(r?.error ?? ok ?? null);
      router.refresh();
    });

  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length) return;
    const n = [...items];
    const [x] = n.splice(from, 1);
    n.splice(to, 0, x);
    setItems(n);
    act(() => reorderMedia(designId, n.map((i) => i.id)));
  };

  return (
    <div className={pending ? "opacity-80" : ""}>
      {canEdit && (
        <>
          <div
            onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}
            className={`flex flex-col items-center justify-center gap-3 border border-dashed px-6 py-10 text-center transition-colors ${over ? "border-ink bg-sand" : "border-beige bg-paper"}`}
          >
            <UploadCloud className="h-8 w-8 text-taupe" strokeWidth={1.1} aria-hidden />
            <p className="text-sm">Drag photos and videos here, or</p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button type="button" className="btn-dark" onClick={() => input.current?.click()}>Choose files</button>
              <label className="sr-only" htmlFor="up-role">Upload as</label>
              <select id="up-role" value={role} onChange={(e) => setRole(e.target.value)} className="field w-auto py-2 text-sm">
                {ROLES.map(([v, l]) => <option key={v} value={v}>Upload as: {l}</option>)}
              </select>
            </div>
            <p className="text-xs text-taupe">JPEG, PNG, WebP, HEIC up to 60 MB · MP4, MOV, WebM up to 8 GB. Unlimited files.</p>
            <input ref={input} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => { if (e.target.files) add(e.target.files); e.target.value = ""; }} />
            <input ref={replaceInput} type="file" accept={ACCEPT} className="hidden" onChange={(e) => { if (e.target.files?.[0] && replaceTarget.current) add([e.target.files[0]], replaceTarget.current); e.target.value = ""; }} />
          </div>
          {ups.length > 0 && (
            <ul className="mt-4 space-y-2" aria-label="Uploads">
              {ups.map((u) => (
                <li key={u.id} className="border border-line bg-ivory px-3 py-2 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate">{u.replaceId ? "Replacing with " : ""}{u.file.name}</span>
                    <span className="shrink-0 text-xs tabular-nums text-taupe">
                      {u.status === "error" ? <span className="text-danger">{u.error}</span> : u.status === "done" ? "Done" : u.status === "queued" ? "Waiting" : u.progress >= 1 ? "Processing…" : `${Math.round(u.progress * 100)}% of ${(u.file.size / 1048576).toFixed(1)} MB`}
                    </span>
                    {u.status === "error" && (
                      <button type="button" className="flex items-center gap-1 text-xs underline" onClick={() => runQueue([u])}><RotateCw className="h-3 w-3" /> Retry</button>
                    )}
                  </div>
                  <div className="mt-1.5 h-0.5 bg-sand" role="progressbar" aria-valuenow={Math.round(u.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={`Upload progress for ${u.file.name}`}>
                    <div className={`h-full transition-[width] ${u.status === "error" ? "bg-danger" : "bg-ink"}`} style={{ width: `${u.progress * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {msg && <p role="status" className="mt-3 text-sm text-danger">{msg}</p>}

      {items.length === 0 ? (
        <p className="mt-6 text-sm text-taupe">No files yet.</p>
      ) : (
        <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4" aria-label="Files. Drag to reorder.">
          {items.map((m, i) => (
            <li
              key={m.id}
              draggable={canEdit}
              onDragStart={(e) => { setDrag(m.id); e.dataTransfer.effectAllowed = "move"; }}
              onDragOver={(e) => { if (drag) e.preventDefault(); }}
              onDrop={(e) => { e.preventDefault(); if (drag && drag !== m.id) move(items.findIndex((x) => x.id === drag), i); setDrag(null); }}
              onDragEnd={() => setDrag(null)}
              className={`group border bg-ivory transition ${drag === m.id ? "opacity-40" : ""} ${coverId === m.id ? "border-ink" : "border-line"}`}
            >
              <div className="relative aspect-square overflow-hidden bg-sand">
                {m.thumb ? <img src={m.thumb} alt={m.name ?? ""} className="h-full w-full object-cover" loading="lazy" /> : (
                  <div className="grid h-full place-items-center text-center text-xs text-taupe"><span><Film className="mx-auto mb-2 h-6 w-6" strokeWidth={1.1} />{m.processing ? "Preparing video preview…" : "Video"}</span></div>
                )}
                {canEdit && <GripVertical className="absolute left-1.5 top-1.5 h-5 w-5 cursor-grab text-ivory drop-shadow" aria-hidden />}
                {coverId === m.id && <span className="eyebrow absolute bottom-1.5 left-1.5 bg-ink px-1.5 py-0.5 text-[9px] text-ivory">Cover</span>}
                {m.kind === "VIDEO" && <span className="eyebrow absolute bottom-1.5 right-1.5 bg-ink/70 px-1.5 py-0.5 text-[9px] text-ivory">Video</span>}
              </div>
              <div className="space-y-2 p-2">
                <p className="truncate text-xs text-taupe" title={m.name ?? ""}>{m.width ? `${m.width}×${m.height} · ` : ""}{(m.size / 1048576).toFixed(1)} MB</p>
                {m.palette.length > 0 && <div className="flex h-2">{m.palette.map((h) => <span key={h} className="flex-1" style={{ background: h }} />)}</div>}
                {canEdit && (
                  <>
                    <label className="sr-only" htmlFor={`role-${m.id}`}>Role</label>
                    <select id={`role-${m.id}`} value={m.role} onChange={(e) => act(() => setMediaRole(m.id, e.target.value as "GALLERY"))} className="field py-1 text-xs">
                      {ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                    <div className="flex flex-wrap gap-0.5">
                      <IconBtn label="Move earlier" onClick={() => move(i, i - 1)} disabled={i === 0}><ChevronLeft className="h-4 w-4" /></IconBtn>
                      <IconBtn label="Move later" onClick={() => move(i, i + 1)} disabled={i === items.length - 1}><ChevronRight className="h-4 w-4" /></IconBtn>
                      {m.kind === "IMAGE" && <IconBtn label="Use as cover" onClick={() => act(() => setCover(designId, m.id))} disabled={coverId === m.id}><Star className="h-4 w-4" /></IconBtn>}
                      {m.kind === "IMAGE" && <IconBtn label="Palette from this image" onClick={() => act(() => paletteFromMedia(designId, m.id))}><Palette className="h-4 w-4" /></IconBtn>}
                      <IconBtn label="Replace file" onClick={() => { replaceTarget.current = m.id; replaceInput.current?.click(); }}><RefreshCw className="h-4 w-4" /></IconBtn>
                      <IconBtn label="Delete file" danger onClick={() => { if (window.confirm("Delete this file permanently?")) act(() => deleteMedia(m.id)); }}><Trash2 className="h-4 w-4" /></IconBtn>
                    </div>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function IconBtn({ label, onClick, children, disabled, danger }: { label: string; onClick: () => void; children: React.ReactNode; disabled?: boolean; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} title={label} aria-label={label}
      className={`grid h-8 w-8 place-items-center transition-colors disabled:opacity-25 ${danger ? "hover:bg-danger hover:text-white" : "hover:bg-sand"}`}>
      {children}
    </button>
  );
}
