import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

export const ensureDir = dir => fs.mkdir(dir, { recursive: true });

export async function readUtf8File(file) {
  try { return await fs.readFile(file, "utf8"); }
  catch (error) { if (error.code === "ENOENT") return null; throw error; }
}

export async function writeJsonFileAtomically(file, payload) {
  await ensureDir(path.dirname(file));
  const temporary = `${file}.${crypto.randomUUID()}.tmp`;
  try {
    await fs.writeFile(temporary, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });
    await fs.rename(temporary, file);
  } finally {
    await fs.rm(temporary, { force: true });
  }
}

// A directory lock serializes read/modify/write across processes as well as instances.
// Never steal a lock based on age: a slow active writer could still own it.
export async function withFileLock(file, operation, { timeoutMs = 5000 } = {}) {
  const lock = `${file}.lock`;
  await ensureDir(path.dirname(file));
  const deadline = Date.now() + timeoutMs;
  while (true) {
    try { await fs.mkdir(lock); break; }
    catch (error) {
      if (error.code !== "EEXIST") throw error;
      if (Date.now() >= deadline) {
        throw Object.assign(new Error(`Store is locked: ${lock}. If a process crashed, verify no writer is running before removing this lock directory.`), { code: "store_locked" });
      }
      await delay(20);
    }
  }
  try { return await operation(); }
  finally { await fs.rmdir(lock); }
}
