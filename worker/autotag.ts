import Anthropic from "@anthropic-ai/sdk";
import type { Job } from "@prisma/client";
import { db } from "../src/lib/db";
import { storage } from "../src/lib/storage";
import { getSecret } from "../src/lib/secrets";
import { PermanentError, type Ctx } from "./types";

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "description", "style", "theme", "materials", "setting", "tags"],
  properties: {
    title: { type: "string", description: "Evocative 2-5 word design name, no client names" },
    description: { type: "string", description: "2-3 sentence editorial description of what is visible" },
    style: { type: "string" },
    theme: { type: "string" },
    materials: { type: "string", description: "Comma-separated materials visibly present" },
    setting: { type: "string", enum: ["INDOOR", "OUTDOOR", "BOTH", "UNKNOWN"] },
    tags: { type: "array", items: { type: "string" }, description: "6-12 lowercase search tags" },
  },
} as const;

async function toBase64(key: string) {
  const { stream } = await storage.get(key);
  const chunks: Buffer[] = [];
  for await (const c of stream) chunks.push(c as Buffer);
  return Buffer.concat(chunks).toString("base64");
}

/** Claude reads the design's photos and proposes metadata. Nothing is written to the design until a person applies it. */
export async function autotag(job: Job, ctx: Ctx) {
  const apiKey = await getSecret("ANTHROPIC_API_KEY");
  if (!apiKey) throw new PermanentError("No Anthropic API key is configured. Add one under Admin → Integrations, then retry.");
  const { designId } = job.payload as { designId: string };
  const d = await db.design.findUnique({ where: { id: designId }, include: { category: true, media: { where: { role: "GALLERY" }, orderBy: { sortOrder: "asc" }, take: 4 } } });
  if (!d) throw new PermanentError("The design no longer exists.");
  const imgs = d.media.filter((m) => (m.variants as Record<string, string> | null)?.md);
  if (!imgs.length) throw new PermanentError("This design has no photos to analyse yet.");

  await ctx.progress(20, `Sending ${imgs.length} photo${imgs.length > 1 ? "s" : ""} to Claude`);
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  for (const m of imgs) content.push({ type: "image", source: { type: "base64", media_type: "image/webp", data: await toBase64((m.variants as Record<string, string>).md) } });
  content.push({
    type: "text",
    text: `These photographs show one event design from the JDOSS Events ${d.library === "WEDDING" ? "wedding" : "corporate"} archive, category “${d.category.name}”.
Describe only what is actually visible. Do not invent elements, brands, venues or people's names. If something is unclear, leave it out.
Write in a refined, editorial tone suitable for a luxury event design studio. Style and theme should be short labels (e.g. "Sculptural Drapery", "Romantic Garden").`,
  });

  const client = new Anthropic({ apiKey });
  const res = await client.beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
    messages: [{ role: "user", content }],
  } as Anthropic.Beta.MessageCreateParamsNonStreaming);
  await ctx.progress(85, "Reading suggestions");

  if (res.stop_reason === "refusal") throw new PermanentError("Claude declined to analyse these images.");
  const text = res.content.find((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")?.text;
  if (!text) throw new Error("Claude returned no suggestions.");
  const out = JSON.parse(text) as Record<string, unknown>;
  if (out.setting === "UNKNOWN") delete out.setting;
  out.tags = ((out.tags as string[]) ?? []).map((t) => t.toLowerCase().trim()).filter(Boolean).slice(0, 12);
  return { ...out, model: res.model, usage: { input: res.usage.input_tokens, output: res.usage.output_tokens } };
}
