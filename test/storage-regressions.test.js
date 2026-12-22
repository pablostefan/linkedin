import { it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createConfig } from "../src/config.js";
import { createLocalState } from "../src/local-state.js";
import { withFileLock } from "../src/storage/files.js";
let dir, config, state;
beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "linkedin-storage-"));
  config = createConfig({ LOCAL_DATA_DIR: dir });
  state = createLocalState(config);
});
afterEach(async () => fs.rm(dir, { recursive: true, force: true }));
it("preserves media on text updates and merges partial media updates", async () => {
  const draft = await state.saveDraft({ content: "Original", postOptions: { image: { path: "/image.png", altText: "Original alt" } } });
  const updated = await state.saveDraft({ draftId: draft.draftId, content: "Updated" });
  assert.deepEqual(updated.postOptions, draft.postOptions);
  const partial = await state.saveDraft({ draftId: draft.draftId, postOptions: { image: { altText: "New alt" } } });
  assert.equal(partial.content, "Updated");
  assert.equal(partial.postOptions.image.path, "/image.png");
  assert.equal(partial.postOptions.image.altText, "New alt");
  const cleared = await state.saveDraft({ draftId: draft.draftId, postOptions: null });
  assert.equal(cleared.postOptions, null);
});
it("does not create a draft when asked to update an unknown ID", async () => {
  await assert.rejects(() => state.saveDraft({ draftId: "missing", content: "Post" }), { code: "draft_not_found" });
  assert.deepEqual(await state.listDrafts(), []);
});
it("does not lose concurrent draft or intent writes", async () => {
  await Promise.all(Array.from({ length: 12 }, (_, i) => createLocalState(config).saveDraft({ content: `Draft ${i}` })));
  assert.equal((await state.listDrafts()).length, 12);
  const intents = await Promise.all(Array.from({ length: 12 }, (_, i) => createLocalState(config).createPublishIntent({ content: `Post ${i}` })));
  for (const intent of intents) assert.ok(await state.getPublishIntent(intent.confirmationId));
});
it("fails on corrupted intents without overwriting them", async () => {
  for (const raw of ["broken", "", "[]", '{"bad":{}}']) {
    await fs.writeFile(config.publishIntentsFilePath, raw);
    await assert.rejects(() => state.createPublishIntent({ content: "Post" }), { code: "publish_intents_corrupted" });
    assert.equal(await fs.readFile(config.publishIntentsFilePath, "utf8"), raw);
  }
});
it("fails on malformed draft schema without overwriting it", async () => {
  await fs.writeFile(config.draftsFilePath, '{"version":1,"drafts":[]}');
  await assert.rejects(() => state.saveDraft({ content: "Post" }), { code: "drafts_file_corrupted" });
});
it("does not steal an occupied lock and releases its own lock after failure", async () => {
  await fs.mkdir(`${config.draftsFilePath}.lock`);
  await assert.rejects(() => withFileLock(config.draftsFilePath, () => assert.fail(), { timeoutMs: 1 }), { code: "store_locked" });
  await fs.rmdir(`${config.draftsFilePath}.lock`);
  await assert.rejects(() => withFileLock(config.draftsFilePath, () => { throw new Error("failed"); }), /failed/);
  await assert.rejects(() => fs.stat(`${config.draftsFilePath}.lock`), { code: "ENOENT" });
});
it("reads legacy prepared intents and prevents reuse of legacy consumed intents", async () => {
  const intent = { confirmationId: "legacy", content: "Post", expiresAt: new Date(Date.now() + 60000).toISOString(), consumedAt: null };
  await fs.writeFile(config.publishIntentsFilePath, JSON.stringify({ legacy: intent }));
  assert.equal((await state.consumePublishIntent("legacy")).ok, true);
  assert.equal((await state.consumePublishIntent("legacy")).code, "used_confirmation_id");
});
it("treats inherited property names as nonexistent IDs", async () => {
  assert.equal(await state.getDraft("__proto__"), null);
  assert.equal(await state.getPublishIntent("constructor"), null);
  assert.equal(await state.deleteDraft("__proto__"), false);
});
it("accepts company mention metadata and rejects member or mismatched URNs", async () => {
  const company = await state.saveDraft({ content: "Company", postOptions: { mentions: [{ name: "Company", urn: "urn:li:organization:123" }] } });
  assert.equal(company.postOptions.mentions[0].type, "organization");
  for (const mention of [{ name: "Person", urn: "urn:li:member:123" }, { type: "person", name: "Company", urn: "urn:li:organization:123" }]) {
    await assert.rejects(() => state.saveDraft({ content: "Post", postOptions: { mentions: [mention] } }), { code: "invalid_draft_post_options" });
  }
});
