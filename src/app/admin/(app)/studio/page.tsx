import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSecret } from "@/lib/secrets";
import { mediaUrl } from "@/lib/media-url";
import { STATUS_TEXT, fmtTime } from "@/lib/video-studio";
import { PageHead, timeAgo, bytes } from "@/components/admin-ui";
import { NewExtraction } from "./new-extraction";

export const metadata = { title: "Video to photo" };

export default async function StudioList() {
  await requireUser("ai.run");
  const [projects, anthropic, replicate] = await Promise.all([
    db.videoProject.findMany({ orderBy: { createdAt: "desc" }, take: 60, include: { createdBy: { select: { name: true } }, _count: { select: { frames: { where: { picked: true } } } } } }),
    getSecret("ANTHROPIC_API_KEY"),
    getSecret("REPLICATE_API_TOKEN"),
  ]);
  return (
    <>
      <PageHead title="Video to photo" eyebrow="AI studio" />
      <div className="grid gap-10 p-6 md:p-10 xl:grid-cols-[minmax(0,1fr)_420px]">
        <section aria-labelledby="past">
          <h2 id="past" className="eyebrow mb-4 text-[10px] text-taupe">Extractions</h2>
          {projects.length === 0 ? (
            <div className="border border-dashed border-line bg-ivory px-6 py-16 text-center">
              <p className="display text-3xl">No videos yet</p>
              <p className="mx-auto mt-3 max-w-md text-sm text-taupe">Upload a wedding or corporate event film. The studio reads every second of it, finds the steady, sharp moments of each installation and gives you full-resolution photographs of the real event.</p>
            </div>
          ) : (
            <ul className="grid gap-5 sm:grid-cols-2 2xl:grid-cols-3">
              {projects.map((p) => (
                <li key={p.id}>
                  <Link href={`/admin/studio/${p.id}`} className="group block border border-line bg-ivory transition-colors hover:border-ink">
                    <div className="relative aspect-video overflow-hidden bg-sand">
                      {p.posterKey ? <img src={mediaUrl(p.posterKey)} alt="" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" /> : <div className="grid h-full place-items-center text-xs text-taupe">Preparing preview</div>}
                      {p.durationSec && <span className="absolute bottom-2 right-2 bg-ink/70 px-1.5 py-0.5 text-[11px] tabular-nums text-ivory">{fmtTime(p.durationSec).replace(/\.\d$/, "")}</span>}
                    </div>
                    <div className="p-4">
                      <p className="font-display text-xl leading-tight">{p.title}</p>
                      <p className="mt-1 text-xs text-taupe">
                        <span className={p.status === "FAILED" ? "text-danger" : p.status === "READY" ? "text-success" : ""}>{STATUS_TEXT[p.status]}</span>
                        {p.status === "READY" && ` · ${p._count.frames} photos`} · {p.library === "WEDDING" ? "Wedding" : "Corporate"} · {bytes(Number(p.sizeBytes))}
                      </p>
                      <p className="mt-1 text-xs text-stone">{p.createdBy?.name ?? "Someone"} · {timeAgo(p.createdAt)}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <aside>
          <NewExtraction hasClaude={!!anthropic} />
          <div className="mt-6 space-y-3 border-t border-line pt-6 text-sm text-taupe">
            <p className="eyebrow text-[10px] text-ink">How it works</p>
            <ol className="list-decimal space-y-2 pl-5">
              <li>The worker decodes the whole video and measures every sampled frame: sharpness, exposure, camera steadiness and scene changes.</li>
              <li>It splits the film into shots and camera moves, keeps the sharpest moment of each, and removes near-duplicates.</li>
              <li>Each pick is re-decoded at the video&rsquo;s full resolution, checking the neighbouring frames to avoid motion blur.</li>
              <li>{anthropic ? "Claude" : "With an Anthropic key, Claude"} identifies the area (stage, entrance, tables…), the shot type and composition, then balances the final set.</li>
              <li>Optional upscaling: classic, or Real-ESRGAN{replicate ? "" : " (needs a Replicate token)"}. Nothing is redrawn or invented.</li>
            </ol>
          </div>
        </aside>
      </div>
    </>
  );
}
