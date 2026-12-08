import fs from "fs";
import os from "os";
import path from "path";
import { randomBytes } from "crypto";
import { pipeline } from "stream/promises";
import { storage } from "../src/lib/storage";

/** Gives a local file path for a storage key (downloads from S3 when needed). */
export async function localCopy(key: string) {
  if (storage.localPath) return { file: storage.localPath(key), cleanup: async () => {} };
  const file = path.join(os.tmpdir(), `jdoss-${randomBytes(6).toString("hex")}${path.extname(key)}`);
  const { stream } = await storage.get(key);
  await pipeline(stream, fs.createWriteStream(file));
  return { file, cleanup: async () => fs.promises.rm(file, { force: true }) };
}
