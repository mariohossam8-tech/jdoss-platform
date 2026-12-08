"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

type Slide = { src: string; srcSet?: string; title: string; category: string; href: string; blur?: string | null };

export function HeroSlideshow({ slides }: { slides: Slide[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || slides.length < 2 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % slides.length), 7000);
    return () => clearInterval(t);
  }, [paused, slides.length]);
  const cur = slides[i];
  return (
    <section className="grain relative h-[100svh] min-h-[640px] overflow-hidden bg-ink text-ivory" aria-roledescription="carousel" aria-label="Featured work">
      {slides.map((s, j) => (
        <div key={s.src} className={`absolute inset-0 transition-opacity duration-[1800ms] ease-in-out ${j === i ? "opacity-100" : "opacity-0"}`} aria-hidden={j !== i}>
          <img
            src={s.src}
            srcSet={s.srcSet}
            sizes="100vw"
            alt=""
            className={`h-full w-full object-cover ${j === i ? "animate-kenburns" : ""}`}
            fetchPriority={j === 0 ? "high" : "low"}
            loading={j === 0 ? "eager" : "lazy"}
            style={{ backgroundImage: s.blur ? `url(${s.blur})` : undefined, backgroundSize: "cover" }}
          />
        </div>
      ))}
      <div className="absolute inset-0 bg-gradient-to-b from-ink/55 via-ink/10 to-ink/75" />
      <div className="relative mx-auto flex h-full max-w-[1600px] flex-col justify-end px-6 pb-10 md:px-10 md:pb-14">
        <p className="eyebrow mb-6 animate-rise text-ivory/80 [animation-delay:200ms]">JDOSS Events · Events Artistry</p>
        <h1 className="display max-w-5xl animate-rise text-[clamp(3.2rem,9vw,9.5rem)] [animation-delay:350ms]">
          We Design Experiences.<br />
          <em className="font-light">We Create Memories.</em>
        </h1>
        <p className="mt-7 max-w-xl animate-rise text-[15px] leading-relaxed text-ivory/80 [animation-delay:550ms] md:text-base">
          A design and production house for weddings, celebrations and corporate experiences. Every installation is imagined in our studio and built by our own production team.
        </p>
        <div className="mt-12 grid animate-rise gap-px bg-ivory/20 [animation-delay:750ms] sm:grid-cols-2 md:max-w-3xl">
          <Link href="/weddings" className="group flex items-center justify-between bg-ink/35 px-6 py-5 backdrop-blur-sm transition-colors duration-500 hover:bg-ivory hover:text-ink">
            <span><span className="eyebrow block text-[10px] opacity-60">Enter</span><span className="font-display text-2xl">Weddings &amp; Celebrations</span></span>
            <span aria-hidden className="text-xl transition-transform duration-500 group-hover:translate-x-1">→</span>
          </Link>
          <Link href="/corporate" className="group flex items-center justify-between bg-ink/35 px-6 py-5 backdrop-blur-sm transition-colors duration-500 hover:bg-ivory hover:text-ink">
            <span><span className="eyebrow block text-[10px] opacity-60">Enter</span><span className="font-display text-2xl">Corporate Events &amp; Experiences</span></span>
            <span aria-hidden className="text-xl transition-transform duration-500 group-hover:translate-x-1">→</span>
          </Link>
        </div>
        {cur && (
          <div className="mt-8 flex items-center justify-between gap-6 text-[11px] uppercase tracking-[0.2em] text-ivory/70">
            <Link href={cur.href} className="link-line truncate">{cur.category} — {cur.title}</Link>
            <div className="flex items-center gap-3">
              {slides.map((_, j) => (
                <button key={j} type="button" onClick={() => setI(j)} aria-label={`Show slide ${j + 1}`} aria-current={j === i} className="flex h-11 items-center">
                  <span className={`block h-px transition-all duration-700 ${j === i ? "w-10 bg-ivory" : "w-5 bg-ivory/40"}`} />
                </button>
              ))}
              <button type="button" onClick={() => setPaused(!paused)} className="ml-2 h-11 px-2" aria-label={paused ? "Play slideshow" : "Pause slideshow"}>{paused ? "Play" : "Pause"}</button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
