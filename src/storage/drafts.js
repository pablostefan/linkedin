import crypto from "node:crypto";
import { normalizePostOptions, mergePostOptions } from "../validation/post.js";
import { readUtf8File, writeJsonFileAtomically, withFileLock, ensureDir } from "./files.js";
const DRAFT_STORE_VERSION = 1;
export class DraftStoreCorruptedError extends Error {
  constructor(filePath, backupPath, cause) {
    super(
      [
        `Draft store is corrupted at ${filePath}.`,
        backupPath ? `Last known good backup: ${backupPath}.` : "No draft backup is available."
      ].join(" ")
    );
    this.name = "DraftStoreCorruptedError";
    this.code = "drafts_file_corrupted";
    this.filePath = filePath;
    this.backupPath = backupPath;
    this.cause = cause;
  }
}

function sortDraftsByUpdatedAt(drafts) {
  return drafts.sort((left, right) => {
    return String(right.updatedAt).localeCompare(String(left.updatedAt));
  });
}

export function createDraftStore(appConfig) {
  const ensureLocalDataDir = () => ensureDir(appConfig.localDataDir);
  async function loadDraftStore() {
    await ensureLocalDataDir();

    const raw = await readUtf8File(appConfig.draftsFilePath);

    if (raw === null) {
      return {
        version: DRAFT_STORE_VERSION,
        drafts: {}
      };
    }

    try {
      const parsed = JSON.parse(raw);

      if (!parsed || parsed.version !== DRAFT_STORE_VERSION || !parsed.drafts ||
          typeof parsed.drafts !== "object" || Array.isArray(parsed.drafts) ||
          Object.values(parsed.drafts).some(d => !d || typeof d.content !== "string" || !d.draftId)) {
        throw new Error("Invalid draft store schema.");
      }
      return {
        version: parsed.version || DRAFT_STORE_VERSION,
        drafts: parsed.drafts || {}
      };
    } catch (error) {
      throw new DraftStoreCorruptedError(
        appConfig.draftsFilePath,
        appConfig.draftsBackupFilePath,
        error
      );
    }
  }

  async function writeDraftStoreAtomically(store) {
    await ensureLocalDataDir();

    await writeJsonFileAtomically(appConfig.draftsFilePath, store);
    await writeJsonFileAtomically(appConfig.draftsBackupFilePath, store);
  }

  async function listDrafts() {
    const store = await loadDraftStore();
    return sortDraftsByUpdatedAt(Object.values(store.drafts));
  }

  async function getDraft(draftId) {
    const store = await loadDraftStore();
    return Object.hasOwn(store.drafts, draftId) ? store.drafts[draftId] : null;
  }

  async function saveDraftUnlocked({ draftId, content, postOptions }) {
    const store = await loadDraftStore();
    const existingDraft = draftId && Object.hasOwn(store.drafts, draftId) ? store.drafts[draftId] : null;
    if (draftId && !existingDraft) {
      throw Object.assign(new Error("Draft not found."), { code: "draft_not_found" });
    }
    if (content === undefined) content = existingDraft?.content;
    postOptions = mergePostOptions(existingDraft?.postOptions, postOptions);
    const normalizedContent = typeof content === "string" ? content.trim() : "";

    if (!normalizedContent) {
      const error = new Error("Draft content must be a non-empty string.");
      error.code = "invalid_draft_content";
      throw error;
    }

    const normalizedPostOptions = normalizePostOptions(postOptions, "invalid_draft_post_options");

    const now = new Date().toISOString();
    const nextDraftId = existingDraft?.draftId || draftId || crypto.randomUUID();

    const nextDraft = {
      draftId: nextDraftId,
      content: normalizedContent,
      postOptions: normalizedPostOptions,
      createdAt: existingDraft?.createdAt || now,
      updatedAt: now
    };

    store.version = DRAFT_STORE_VERSION;
    store.drafts[nextDraftId] = nextDraft;
    await writeDraftStoreAtomically(store);

    return nextDraft;
  }

  async function deleteDraftUnlocked(draftId, expected) {
    const store = await loadDraftStore();

    if (!Object.hasOwn(store.drafts, draftId)) {
      return false;
    }

    if (expected && JSON.stringify(store.drafts[draftId]) !== JSON.stringify(expected)) {
      throw Object.assign(new Error("Draft changed after approval. Review it again."), { code: "draft_changed" });
    }
    delete store.drafts[draftId];
    await writeDraftStoreAtomically(store);

    return true;
  }

  const saveDraft = args => withFileLock(appConfig.draftsFilePath, () => saveDraftUnlocked(args));
  const deleteDraft = (id, expected) => withFileLock(appConfig.draftsFilePath, () => deleteDraftUnlocked(id, expected));
  return { listDrafts, getDraft, saveDraft, deleteDraft, loadDraftStore, writeDraftStoreAtomically: store => withFileLock(appConfig.draftsFilePath, () => writeDraftStoreAtomically(store)) };
}
