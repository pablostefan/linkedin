import path from "node:path";
import { fileURLToPath } from "node:url";

const currentFilePath = fileURLToPath(import.meta.url);
const currentDirPath = path.dirname(currentFilePath);

export function createConfig(env = process.env) {
  const localDataDir = path.resolve(env.LOCAL_DATA_DIR || path.resolve(currentDirPath, "../.local/linkedin"));
  const ttl = Number(env.PUBLISH_INTENT_TTL_MS || 10 * 60 * 1000);
  if (!Number.isFinite(ttl) || ttl <= 0) throw Object.assign(new Error("PUBLISH_INTENT_TTL_MS must be positive and finite."), { code: "invalid_config" });

  return {
    localDataDir,
    draftsFilePath: path.join(localDataDir, "drafts.json"),
    draftsBackupFilePath: path.join(localDataDir, "drafts.backup.json"),
    publishHistoryFilePath: path.join(localDataDir, "publish-history.jsonl"),
    publishIntentsFilePath: path.join(localDataDir, "publish-intents.json"),
    postsFilePath: path.join(localDataDir, "zernio-posts.json"),
    publishIntentTtlMs: ttl,
    zernioAccountId: env.ZERNIO_ACCOUNT_ID || "69d527827dea335c2bc20f6f",
    zernioOrganizationUrn: env.ZERNIO_ORGANIZATION_URN || "urn:li:organization:112832146"
  };
}
export const config = createConfig();
