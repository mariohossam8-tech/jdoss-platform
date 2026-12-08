import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { db } from "./db";

function key() {
  const s = process.env.APP_SECRET;
  if (!s || s.length < 32) throw new Error("APP_SECRET must be set (32+ chars)");
  return createHash("sha256").update(s).digest();
}

export function encrypt(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64")).join(".");
}

export function decrypt(blob: string) {
  const [iv, tag, enc] = blob.split(".").map((p) => Buffer.from(p, "base64"));
  const d = createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
}

export const INTEGRATIONS = [
  {
    key: "ANTHROPIC_API_KEY",
    name: "Anthropic (Claude)",
    purpose: "Image understanding: auto-tagging designs, scene labelling for video extraction, moodboard concepts, Design DNA.",
    url: "https://console.anthropic.com/settings/keys",
    phase: 1,
  },
  {
    key: "REPLICATE_API_TOKEN",
    name: "Replicate",
    purpose: "Object segmentation for the Color Studio, content-preserving upscaling, and image embeddings for the similar-design finder.",
    url: "https://replicate.com/account/api-tokens",
    phase: 2,
  },
] as const;

export type IntegrationKey = (typeof INTEGRATIONS)[number]["key"];

/** Server-side only. Database value wins over environment variable. */
export async function getSecret(k: IntegrationKey): Promise<string | null> {
  const row = await db.integrationSetting.findUnique({ where: { key: k } });
  if (row) return decrypt(row.cipher);
  return process.env[k] ?? null;
}
