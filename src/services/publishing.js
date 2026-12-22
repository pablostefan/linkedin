import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { normalizePostOptions, mergePostOptions } from "../validation/post.js";

const fail = (code, message) => Object.assign(new Error(message), { code });
async function fingerprint(file) {
  const stat = await fs.stat(file);
  if (!stat.isFile()) throw fail("invalid_image", "Image path must refer to a file.");
  return crypto.createHash("sha256").update(await fs.readFile(file)).digest("hex");
}
function validateSchedule(scheduledFor, timezone) {
  if (scheduledFor && (!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(scheduledFor) || !Number.isFinite(Date.parse(scheduledFor)) || Date.parse(scheduledFor) <= Date.now())) {
    throw fail("invalid_schedule", "Use a future ISO 8601 datetime with an explicit offset.");
  }
  if (timezone) {
    try { new Intl.DateTimeFormat("en", { timeZone: timezone }); }
    catch { throw fail("invalid_timezone", "Timezone must be a valid IANA timezone."); }
  }
}

export function createPublishingService({ state, config, adapter }) {
  async function prepare(input) {
    if (input.draftId) {
      const draft = await state.getDraft(input.draftId);
      if (!draft) throw fail("draft_not_found", "Draft not found.");
      input = { ...input, content: input.content ?? draft.content, postOptions: mergePostOptions(draft.postOptions, input.postOptions) };
    }
    if (typeof input.content !== "string" || !input.content.trim()) throw fail("invalid_publish_content", "Publish content must be a non-empty string.");
    validateSchedule(input.scheduledFor, input.timezone);
    const postOptions = normalizePostOptions(input.postOptions, "invalid_publish_post_options");
    let content = input.content;
    const warnings = [];
    const delivery = { accountId: config.zernioAccountId };
    if (postOptions?.article) {
      const { source } = postOptions.article;
      let url;
      try { url = new URL(source); } catch { throw fail("invalid_article_url", "Article source must be an HTTP(S) URL."); }
      if (!["http:", "https:"].includes(url.protocol)) throw fail("invalid_article_url", "Article source must be an HTTP(S) URL.");
      if (!content.includes(source)) content = `${content.trim()}\n\n${source}`;
      warnings.push("O Zernio CLI usa o link no texto; título, descrição e miniatura personalizados não são enviados. A prévia depende do LinkedIn e da página.");
    }
    if (postOptions?.image) {
      const imagePath = path.resolve(postOptions.image.path);
      delivery.imagePath = imagePath;
      delivery.imageHash = await fingerprint(imagePath);
      if (postOptions.image.altText) warnings.push("O Zernio CLI instalado não envia texto alternativo; o valor fica apenas no registro local.");
    }
    return state.createPublishIntent({ ...input, content, postOptions, delivery, warnings });
  }

  async function validatePreparedIntent(prepared, approvedPreparation) {
    if (approvedPreparation && JSON.stringify(prepared) !== JSON.stringify(approvedPreparation)) {
      throw fail("preparation_changed", "Preparation changed after approval. Prepare and approve again.");
    }
    validateSchedule(prepared.scheduledFor, prepared.timezone);
    if (!prepared.delivery && (prepared.postOptions?.image || prepared.postOptions?.article)) {
      throw fail("prepare_again_required", "Prepare this media post again to review the exact delivery options.");
    }
    if (prepared.delivery?.imagePath && await fingerprint(prepared.delivery.imagePath) !== prepared.delivery.imageHash) {
      throw fail("image_changed", "Image changed after preparation. Prepare and review it again.");
    }
  }

  async function sendPreparedIntent(intent) {
    const options = intent.scheduledFor ? { scheduledFor: intent.scheduledFor, timezone: intent.timezone || "UTC" } : {};
    let sending = false;
    try {
      if (intent.delivery?.imagePath) {
        const uploaded = await adapter.uploadMedia(intent.delivery.imagePath);
        options.imageUrls = [uploaded.url];
      }
      sending = true;
      return { result: await adapter.publishPost({ content: intent.content, accountId: intent.delivery?.accountId || config.zernioAccountId, options }), sending };
    } catch (error) {
      return { error, sending };
    }
  }

  async function confirm(id, approvedPreparation) {
    const prepared = await state.getPublishIntent(id);
    if (!prepared) throw fail("invalid_confirmation_id", "Confirmation ID is invalid.");
    if (!prepared.consumedAt) {
      await validatePreparedIntent(prepared, approvedPreparation);
    }
    const claimed = await state.consumePublishIntent(id, prepared);
    if (!claimed.ok) throw fail(claimed.code, claimed.message);
    const intent = claimed.intent;
    const sent = await sendPreparedIntent(intent);
    if (sent.error) {
      const status = sent.sending ? "uncertain" : "failed";
      await state.recordPublishResult(id, { status, error: { code: sent.error.code || "publish_error", message: sent.error.message } });
      const code = sent.sending ? "publish_outcome_uncertain" : "publish_failed";
      throw fail(code, `${sent.error.message} Inspect publish_get with confirmationId=${id} before preparing another attempt.`);
    }
    const result = sent.result;
    // Persist the response before appending history so it survives a history write failure.
    const status = intent.scheduledFor ? "scheduled" : "published";
    await state.recordPublishResult(id, { status, result });
    const entry = {
      confirmationId: id, draftId: intent.draftId, content: intent.content,
      postOptions: intent.postOptions, status,
      ...(intent.scheduledFor ? { scheduledFor: intent.scheduledFor, timezone: intent.timezone || "UTC" } : {}),
      publishedAt: new Date().toISOString(), zernioResponse: result
    };
    try { await state.appendHistoryEntry(entry); }
    catch (cause) { throw fail("publish_history_write_failed", `Zernio responded, but history could not be saved. Inspect publish_get with confirmationId=${id}; do not resend. ${cause.message}`); }
    return entry;
  }
  return { prepare, confirm };
}
