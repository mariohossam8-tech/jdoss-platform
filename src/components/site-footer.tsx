import Link from "next/link";
import { Wordmark } from "./brand";

export function SiteFooter() {
  return (
    <footer className="grain relative overflow-hidden bg-burgundy text-ivory">
      <div className="mx-auto grid max-w-[1600px] gap-14 px-6 py-20 md:grid-cols-12 md:px-10">
        <div className="md:col-span-5">
          <Wordmark stacked className="items-start! [&>span]:items-start!" />
          <p className="mt-8 max-w-sm font-display text-2xl font-light italic leading-snug text-ivory/85">
            We design experiences. We create memories.
          </p>
        </div>
        <div className="md:col-span-2">
          <p className="eyebrow mb-5 text-ivory/50">Archive</p>
          <ul className="space-y-3 text-sm">
            <li><Link className="link-line" href="/weddings">Wedding Library</Link></li>
            <li><Link className="link-line" href="/corporate">Corporate Library</Link></li>
            <li><Link className="link-line" href="/portfolio">Portfolio</Link></li>
            <li><Link className="link-line" href="/search">Search</Link></li>
          </ul>
        </div>
        <div className="md:col-span-2">
          <p className="eyebrow mb-5 text-ivory/50">Studio</p>
          <ul className="space-y-3 text-sm">
            <li><Link className="link-line" href="/studio">AI Creative Studio</Link></li>
            <li><Link className="link-line" href="/services">Services</Link></li>
            <li><Link className="link-line" href="/contact">Inquire</Link></li>
            <li><Link className="link-line" href="/admin">Team sign in</Link></li>
          </ul>
        </div>
        <div className="md:col-span-3">
          <p className="eyebrow mb-5 text-ivory/50">Begin a conversation</p>
          <p className="text-sm leading-relaxed text-ivory/80">Tell us about the day you are imagining. Our designers reply within two working days.</p>
          <Link href="/contact" className="btn mt-6 border border-ivory/60 hover:bg-ivory hover:text-burgundy">Start an inquiry</Link>
        </div>
      </div>
      <div className="mx-auto flex max-w-[1600px] flex-col justify-between gap-2 border-t border-ivory/15 px-6 py-6 text-[11px] uppercase tracking-[0.2em] text-ivory/45 md:flex-row md:px-10">
        <span>© {new Date().getFullYear()} JDOSS Events</span>
        <span>Weddings · Celebrations · Corporate Experiences</span>
      </div>
    </footer>
  );
}
