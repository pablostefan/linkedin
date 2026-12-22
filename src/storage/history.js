import fs from "node:fs/promises";
import { readUtf8File, ensureDir } from "./files.js";
export function createHistoryStore(appConfig) {
  const ensureLocalDataDir = () => ensureDir(appConfig.localDataDir);
  async function appendHistoryEntry(entry) {
    await ensureLocalDataDir();
    await fs.appendFile(appConfig.publishHistoryFilePath, `${JSON.stringify(entry)}\n`, "utf8");
    return entry;
  }

  async function listHistory({ limit = 20 } = {}) {
    await ensureLocalDataDir();

    const raw = await readUtf8File(appConfig.publishHistoryFilePath);

    if (!raw) {
      return [];
    }

    const lines = raw
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    const entries = lines.map((line, index) => {
      try {
        return JSON.parse(line);
      } catch (error) {
        const parseError = new Error(`Publish history is corrupted at line ${index + 1}.`);
        parseError.code = "publish_history_corrupted";
        throw parseError;
      }
    });

    return entries.slice(-limit).reverse();
  }

  return { appendHistoryEntry, listHistory };
}
