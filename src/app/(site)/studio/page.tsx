import type { Metadata } from "next";
import Link from "next/link";
import { Film, Palette, LayoutDashboard, ScanSearch, Dna, FileSpreadsheet, Presentation } from "lucide-react";

export const metadata: Metadata = { title: "AI Creative Studio" };

const TOOLS = [
  { Icon: Film, t: "Video to Photography", phase: 2, d: "Upload a wedding or corporate film. The studio samples every scene, scores sharpness and exposure, removes near-duplicates, recognises stages, entrances, tables and details, and hands back the best real frames, sorted by area, ready to download as a ZIP.", promise: "Real frames only. Nothing is redrawn or invented." },
  { Icon: Palette, t: "Colour Transformation", phase: 3, d: "Select one element by AI segmentation or brush, choose a palette or HEX, and see it recoloured while texture, shadow and every other element stay exactly as photographed. Compare side by side or with a slider.", promise: "Only the selected element changes colour." },
  { Icon: LayoutDashboard, t: "Moodboard & Concept", phase: 4, d: "Arrange references freely, then let the studio read palette, materials, forms, florals and lighting, and draft a structured concept with title, direction and installation ideas. Export as PDF.", promise: "" },
  { Icon: Presentation, t: "Client Presentations", phase: 4, d: "Build a private, client-specific presentation from library designs and colour variations. Share a protected link, let clients mark favourites, export to PDF.", promise: "" },
  { Icon: ScanSearch, t: "Similar Design Finder", phase: 5, d: "Upload a reference photograph and find the closest designs in our own archive by visual similarity.", promise: "" },
  { Icon: Dna, t: "Design DNA & Smart Collections", phase: 5, d: "Analyse the archive to describe our recurring materials, colours and forms, and group designs into editable collections such as Romantic Garden or Sculptural Installations.", promise: "" },
  { Icon: FileSpreadsheet, t: "Production Sheets", phase: 5, d: "Turn any design into a production sheet with photography, dimensions, materials, colour references and installation notes.", promise: "" },
];

export default function Studio() {
  return (
    <>
      <section className="grain relative bg-ink text-ivory">
        <div className="mx-auto max-w-[1600px] px-6 pb-20 pt-40 md:px-10 md:pb-28 md:pt-48">
          <p className="eyebrow animate-rise text-ivory/60">AI Creative Studio</p>
          <h1 className="display mt-5 max-w-5xl animate-rise text-[clamp(3rem,8vw,8rem)] [animation-delay:150ms]">Find. Extract. <em>Visualise.</em></h1>
          <p className="mt-8 max-w-2xl animate-rise text-[15px] leading-relaxed text-ivory/75 [animation-delay:300ms]">
            A private workspace for the JDOSS team. Every tool runs on real AI services through our own servers, processes in the background so you can keep working, and keeps a history you can return to. The rule throughout: AI helps us see our work, it never redesigns it.
          </p>
          <Link href="/admin" className="btn mt-10 animate-rise border border-ivory/50 [animation-delay:450ms] hover:bg-ivory hover:text-ink">Team sign in</Link>
        </div>
      </section>
      <section className="mx-auto max-w-[1600px] px-6 py-20 md:px-10 md:py-28">
        <ol className="grid gap-px bg-line md:grid-cols-2">
          {TOOLS.map(({ Icon, t, d, phase, promise }) => (
            <li key={t} className="flex flex-col bg-ivory p-8 md:p-12">
              <div className="flex items-center justify-between">
                <Icon className="h-7 w-7 text-oxblood" strokeWidth={1.1} aria-hidden />
                {phase <= 2
                  ? <Link href="/admin/studio" className="eyebrow border border-oxblood px-2.5 py-1 text-[10px] text-oxblood hover:bg-oxblood hover:text-ivory">Live for the team · open</Link>
                  : <span className="eyebrow border border-line px-2.5 py-1 text-[10px] text-taupe">In development · phase {phase}</span>}
              </div>
              <h2 className="display mt-8 text-4xl md:text-5xl">{t}</h2>
              <p className="mt-4 text-[15px] leading-relaxed text-taupe">{d}</p>
              {promise && <p className="mt-6 border-l-2 border-oxblood pl-4 font-display text-xl italic">{promise}</p>}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
