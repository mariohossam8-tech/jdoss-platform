"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, Search, X } from "lucide-react";
import { Wordmark } from "./brand";

const NAV = [
  { href: "/weddings", label: "Weddings" },
  { href: "/corporate", label: "Corporate" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/studio", label: "AI Studio" },
  { href: "/services", label: "Services" },
];

const OVERLAY = ["/", "/weddings", "/corporate", "/studio", "/services", "/portfolio"];

export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
  }, [open]);

  const light = OVERLAY.includes(path) && !scrolled && !open;
  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-[background-color,color,box-shadow,padding] duration-500 ${
          light ? "bg-transparent py-6 text-ivory" : "bg-ivory/92 py-3.5 text-ink shadow-[0_1px_0_var(--color-line)] backdrop-blur-md"
        }`}
      >
        <div className="mx-auto flex max-w-[1600px] items-center justify-between px-5 md:px-10">
          <Link href="/" aria-label="JDOSS Events home" className="shrink-0">
            <Wordmark />
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-9 lg:flex">
            {NAV.map((n) => {
              const active = path === n.href || path.startsWith(n.href + "/");
              return (
                <Link key={n.href} href={n.href} className={`eyebrow link-line py-1 ${active ? "bg-[length:100%_1px]" : ""}`} aria-current={active ? "page" : undefined}>
                  {n.label}
                </Link>
              );
            })}
          </nav>
          <div className="flex items-center gap-1 md:gap-3">
            <Link href="/search" aria-label="Search the archive" className="grid h-11 w-11 place-items-center">
              <Search className="h-[18px] w-[18px]" strokeWidth={1.4} />
            </Link>
            <Link href="/contact" className={`btn hidden border md:inline-flex ${light ? "border-ivory/70 hover:bg-ivory hover:text-ink" : "border-ink/70 hover:bg-ink hover:text-ivory"}`}>
              Inquire
            </Link>
            <button type="button" className="grid h-11 w-11 place-items-center lg:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? <X className="h-5 w-5" strokeWidth={1.3} /> : <Menu className="h-5 w-5" strokeWidth={1.3} />}
            </button>
          </div>
        </div>
      </header>
      <div className={`fixed inset-0 z-40 flex flex-col justify-between bg-ivory px-6 pb-10 pt-28 transition-opacity duration-500 lg:hidden ${open ? "opacity-100" : "pointer-events-none opacity-0"}`} aria-hidden={!open}>
        <nav aria-label="Mobile" className="flex flex-col gap-1">
          {[...NAV, { href: "/contact", label: "Inquire" }].map((n, i) => (
            <Link key={n.href} href={n.href} tabIndex={open ? 0 : -1} className="display border-b border-line py-3 text-5xl" style={{ transitionDelay: `${i * 40}ms` }}>
              {n.label}
            </Link>
          ))}
        </nav>
        <Link href="/admin" tabIndex={open ? 0 : -1} className="eyebrow text-taupe">Team sign in</Link>
      </div>
    </>
  );
}
