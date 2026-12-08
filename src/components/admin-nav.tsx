"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { LayoutDashboard, Heart, Building2, FolderTree, Library, Users, KeyRound, Activity, Inbox, Film, ExternalLink, LogOut, Menu, X, Search } from "lucide-react";
import { Monogram } from "./brand";

type Item = { href: string; label: string; icon: keyof typeof ICONS; match?: string };
const ICONS = { LayoutDashboard, Heart, Building2, FolderTree, Library, Users, KeyRound, Activity, Inbox, Search, Film };

export function AdminNav({ items, user, logout }: { items: Item[]; user: { name: string; role: string }; logout: () => Promise<void> }) {
  const path = usePathname();
  const search = useSearchParams().toString();
  const [open, setOpen] = useState(false);
  const nav = (
    <nav aria-label="Admin" className="flex flex-col gap-0.5">
      {items.map((it) => {
        const I = ICONS[it.icon];
        const active = it.match ? path.startsWith("/admin/designs") && (search.includes(it.match) || (it.match === "library=WEDDING" && !search.includes("library="))) : it.href === "/admin" ? path === "/admin" : path.startsWith(it.href.split("?")[0]);
        return (
          <Link key={it.href} href={it.href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined}
            className={`flex min-h-11 items-center gap-3 px-3 text-[13px] transition-colors ${active ? "bg-ivory/10 text-ivory" : "text-ivory/65 hover:bg-ivory/5 hover:text-ivory"}`}>
            <I className="h-4 w-4 shrink-0" strokeWidth={1.4} />{it.label}
          </Link>
        );
      })}
    </nav>
  );
  return (
    <>
      <div className="sticky top-0 z-40 flex items-center justify-between bg-ink px-4 py-2 text-ivory lg:hidden">
        <Link href="/admin" className="flex items-center gap-2"><Monogram className="h-8 w-auto" /><span className="eyebrow text-[10px]">Workspace</span></Link>
        <button type="button" onClick={() => setOpen(!open)} className="grid h-11 w-11 place-items-center" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open}>{open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button>
      </div>
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-ink px-3 py-6 text-ivory transition-transform lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <Link href="/admin" className="mb-8 flex items-center gap-3 px-3"><Monogram className="h-10 w-auto" /><span className="leading-tight"><span className="block text-sm tracking-[0.3em]">JDOSS</span><span className="eyebrow text-[9px] text-ivory/50">Workspace</span></span></Link>
        <div className="flex-1 overflow-y-auto">{nav}</div>
        <div className="mt-6 border-t border-ivory/10 pt-4">
          <Link href="/" target="_blank" className="flex min-h-11 items-center gap-3 px-3 text-[13px] text-ivory/65 hover:text-ivory"><ExternalLink className="h-4 w-4" strokeWidth={1.4} />View website</Link>
          <div className="px-3 py-2"><p className="text-sm">{user.name}</p><p className="text-xs text-ivory/50">{user.role}</p></div>
          <form action={logout}><button className="flex min-h-11 w-full items-center gap-3 px-3 text-[13px] text-ivory/65 hover:text-ivory"><LogOut className="h-4 w-4" strokeWidth={1.4} />Sign out</button></form>
        </div>
      </aside>
      {open && <button type="button" aria-label="Close menu" className="fixed inset-0 z-40 bg-ink/40 lg:hidden" onClick={() => setOpen(false)} />}
    </>
  );
}
