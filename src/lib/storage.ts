import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import { Readable } from "stream";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";

/**
 * Media storage. Local disk in development (STORAGE_DIR); any S3-compatible bucket in production
 * (AWS S3, Cloudflare R2, Backblaze, MinIO) by setting STORAGE_DRIVER=s3 and the S3_* variables.
 */
export interface StorageDriver {
  put(key: string, body: Buffer | Readable, contentType: string, size?: number): Promise<void>;
  get(key: string, range?: { start: number; end: number }): Promise<{ stream: Readable; size: number }>;
  stat(key: string): Promise<{ size: number } | null>;
  remove(key: string): Promise<void>;
  localPath?(key: string): string;
}

const safe = (key: string) => {
  const k = path.posix.normalize(key).replace(/^\/+/, "");
  if (k.startsWith("..")) throw new Error("bad key");
  return k;
};

class LocalDriver implements StorageDriver {
  root = path.resolve(process.env.STORAGE_DIR || "./storage");
  localPath(key: string) {
    return path.join(this.root, safe(key));
  }
  async put(key: string, body: Buffer | Readable) {
    const p = this.localPath(key);
    await fsp.mkdir(path.dirname(p), { recursive: true });
    if (Buffer.isBuffer(body)) await fsp.writeFile(p, body);
    else
      await new Promise<void>((res, rej) => {
        const w = fs.createWriteStream(p);
        body.pipe(w).on("finish", () => res()).on("error", rej);
        body.on("error", rej);
      });
  }
  async get(key: string, range?: { start: number; end: number }) {
    const p = this.localPath(key);
    const { size } = await fsp.stat(p);
    return { stream: fs.createReadStream(p, range), size };
  }
  async stat(key: string) {
    try {
      return { size: (await fsp.stat(this.localPath(key))).size };
    } catch {
      return null;
    }
  }
  async remove(key: string) {
    await fsp.rm(this.localPath(key), { force: true });
  }
}

class S3Driver implements StorageDriver {
  bucket = process.env.S3_BUCKET!;
  client = new S3Client({
    region: process.env.S3_REGION || "auto",
    endpoint: process.env.S3_ENDPOINT || undefined,
    forcePathStyle: !!process.env.S3_ENDPOINT,
    credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID!, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY! },
  });
  async put(key: string, body: Buffer | Readable, contentType: string, size?: number) {
    await this.client.send(
      new PutObjectCommand({ Bucket: this.bucket, Key: safe(key), Body: body, ContentType: contentType, ContentLength: size }),
    );
  }
  async get(key: string, range?: { start: number; end: number }) {
    const r = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: safe(key), Range: range ? `bytes=${range.start}-${range.end}` : undefined }),
    );
    const total = r.ContentRange ? Number(r.ContentRange.split("/")[1]) : Number(r.ContentLength);
    return { stream: r.Body as Readable, size: total };
  }
  async stat(key: string) {
    try {
      const r = await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: safe(key) }));
      return { size: Number(r.ContentLength) };
    } catch {
      return null;
    }
  }
  async remove(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: safe(key) }));
  }
}

const g = globalThis as unknown as { __storage?: StorageDriver };
export const storage: StorageDriver = g.__storage ?? (process.env.STORAGE_DRIVER === "s3" ? new S3Driver() : new LocalDriver());
g.__storage = storage;
