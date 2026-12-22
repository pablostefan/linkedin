import crypto from "node:crypto";
import { normalizePostOptions } from "../validation/post.js";
import { readUtf8File, writeJsonFileAtomically, withFileLock } from "./files.js";

export function createIntentStore(config, { now = Date.now } = {}) {
  const file = config.publishIntentsFilePath;
  const mutate = operation => withFileLock(file, async () => {
    const store = await load();
    const result = await operation(store);
    await writeJsonFileAtomically(file, store);
    return result;
  });
  async function load() {
    const raw = await readUtf8File(file);
    if (raw === null) return {};
    try {
      const store = JSON.parse(raw);
      if (!store || typeof store !== "object" || Array.isArray(store) ||
          Object.entries(store).some(([id, i]) => !i || i.confirmationId !== id ||
            typeof i.content !== "string" || !Number.isFinite(Date.parse(i.expiresAt)))) {
        throw new Error("Invalid intent store schema.");
      }
      return store;
    } catch (cause) {
      throw Object.assign(new Error(`Publish preparations are corrupted: ${file}. Restore a valid backup before continuing.`), { code: "publish_intents_corrupted", cause });
    }
  }
  async function createPublishIntent({ content, draftId = null, postOptions, rawContent = null, scheduledFor = null, timezone = null, delivery = null, warnings = [] }) {
    if (typeof content !== "string" || !content.trim()) {
      throw Object.assign(new Error("Publish content must be a non-empty string."), { code: "invalid_publish_content" });
    }
    const timestamp = now();
    const intent = {
      confirmationId: crypto.randomUUID(), draftId, content: content.trim(),
      postOptions: normalizePostOptions(postOptions, "invalid_publish_post_options"),
      ...(rawContent ? { rawContent: rawContent.trim() } : {}),
      ...(scheduledFor ? { scheduledFor } : {}), ...(timezone ? { timezone } : {}),
      ...(delivery ? { delivery } : {}), ...(warnings.length ? { warnings } : {}),
      createdAt: new Date(timestamp).toISOString(),
      expiresAt: new Date(timestamp + config.publishIntentTtlMs).toISOString(),
      consumedAt: null, status: "prepared"
    };
    await mutate(store => { store[intent.confirmationId] = intent; });
    return intent;
  }
  async function consumePublishIntent(id, expected) {
    return mutate(store => {
      const intent = Object.hasOwn(store, id) ? store[id] : null;
      const failure = (code, status, message) => ({ ok: false, code, status, message });
      if (!intent) return failure("invalid_confirmation_id", 400, "Confirmation ID is invalid.");
      if (intent.consumedAt) return failure("used_confirmation_id", 409, "Confirmation ID was already used. Inspect publish_get before preparing again.");
      if (expected && JSON.stringify(intent) !== JSON.stringify(expected)) return failure("preparation_changed", 409, "Preparation changed after review. Prepare and approve again.");
      if (Date.parse(intent.expiresAt) <= now()) return failure("expired_confirmation_id", 410, "Confirmation ID expired. Prepare the publish again.");
      intent.consumedAt = new Date(now()).toISOString();
      intent.status = "publishing";
      return { ok: true, intent: { ...intent } };
    });
  }
  async function recordPublishResult(id, { status, result = null, error = null }) {
    return mutate(store => {
      const intent = Object.hasOwn(store, id) ? store[id] : null;
      if (!intent?.consumedAt || intent.status !== "publishing") {
        throw Object.assign(new Error("Publication is not in progress."), { code: "invalid_publish_transition" });
      }
      if (!["published", "scheduled", "failed", "uncertain"].includes(status)) throw new Error("Invalid publication status.");
      Object.assign(intent, { status, result, error, finishedAt: new Date(now()).toISOString() });
      return intent;
    });
  }
  async function getPublishIntent(id) { const store = await load(); return Object.hasOwn(store, id) ? store[id] : null; }
  return { createPublishIntent, consumePublishIntent, recordPublishResult, getPublishIntent };
}
