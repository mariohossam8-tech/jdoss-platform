"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { collectionItems } from "../../../actions";

type I = { id: string; title: string; category: string; thumb: string | null };

export function CollectionItems({ id, items: initial, canEdit }: { id: string; items: I[]; canEdit: boolean }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [drag, setDrag] = useState<number | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => setItems(initial), [initial]);
  const save = (n: I[]) => { setItems(n); start(async () => { await collectionItems(id, n.map((x) => x.id)); router.refresh(); }); };
  const move = (from: number, to: number) => { if (to < 0 || to >= items.length) return; const n = [...items]; const [x] = n.splice(from, 1); n.splice(to, 0, x); save(n); };
  if (!items.length) return <p className="text-sm text-taupe">Empty. In the library, select designs and choose “Add to collection”.</p>;
  return (
    <ul className={`grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6 ${pending ? "opacity-70" : ""}`}>
      {items.map((it, i) => (
        <li key={it.id} draggable={canEdit} onDragStart={() => setDrag(i)} onDragOver={(e) => drag !== null && e.preventDefault()} onDrop={() => { if (drag !== null) move(drag, i); setDrag(null); }}
          className={`border border-line bg-ivory ${drag === i ? "opacity-40" : ""}`}>
          <Link href={`/admin/designs/${it.id}`} className="block aspect-[3/4] overflow-hidden bg-sand">{it.thumb && <img src={it.thumb} alt="" className="h-full w-full object-cover" loading="lazy" />}</Link>
          <div className="p-2">
            <p className="truncate text-xs">{it.title}</p>
            {canEdit && (
              <div className="mt-1 flex">
                <button type="button" className="grid h-8 w-8 place-items-center hover:bg-sand disabled:opacity-25" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label="Move earlier"><ChevronLeft className="h-4 w-4" /></button>
                <button type="button" className="grid h-8 w-8 place-items-center hover:bg-sand disabled:opacity-25" disabled={i === items.length - 1} onClick={() => move(i, i + 1)} aria-label="Move later"><ChevronRight className="h-4 w-4" /></button>
                <button type="button" className="ml-auto grid h-8 w-8 place-items-center hover:bg-danger hover:text-white" onClick={() => save(items.filter((x) => x.id !== it.id))} aria-label={`Remove ${it.title} from collection`}><X className="h-4 w-4" /></button>
              </div>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
