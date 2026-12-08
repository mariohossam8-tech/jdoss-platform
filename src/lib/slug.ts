import { randomBytes } from "crypto";

export function slugify(s: string) {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70) || "item";
}

export function uniqueSlug(s: string) {
  return `${slugify(s)}-${randomBytes(3).toString("hex")}`;
}
