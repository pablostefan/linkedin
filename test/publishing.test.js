import { it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createConfig } from "../src/config.js";
import { createLocalState } from "../src/local-state.js";
import { createPublishingService } from "../src/services/publishing.js";

let dir, config, state, adapter, service, calls;
beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "linkedin-publishing-"));
  config = createConfig({ LOCAL_DATA_DIR: dir });
  state = createLocalState(config);
  calls = [];
  adapter = {
    async publishPost(input) { calls.push(input); return { id: "post-1" }; },
    async uploadMedia(file) { return { url: "https://media.example/image.png" }; }
  };
  service = createPublishingService({ state, config, adapter });
});
afterEach(async () => fs.rm(dir, { recursive: true, force: true }));

it("publishes the prepared snapshot across state instances and records history", async () => {
  const draft = await state.saveDraft({ content: "Approved a=b" });
  const intent = await service.prepare({ draftId: draft.draftId, content: draft.content });
  await state.saveDraft({ draftId: draft.draftId, content: "Later edit" });
  config.zernioAccountId = "other-account";
  const restarted = createPublishingService({ state: createLocalState(config), config, adapter });
  const result = await restarted.confirm(intent.confirmationId);
  assert.equal(result.content, "Approved a=b");
  assert.equal(calls[0].accountId, intent.delivery.accountId);
  assert.equal((await state.listHistory()).length, 1);
  assert.equal((await state.getPublishIntent(intent.confirmationId)).status, "published");
  await assert.rejects(() => restarted.confirm(intent.confirmationId), { code: "used_confirmation_id" });
  assert.equal(calls.length, 1);
});

it("only sends once for concurrent confirmations", async () => {
  const intent = await service.prepare({ content: "Once" });
  const outcomes = await Promise.allSettled(Array.from({ length: 6 }, () =>
    createPublishingService({ state: createLocalState(config), config, adapter }).confirm(intent.confirmationId)));
  assert.equal(outcomes.filter(x => x.status === "fulfilled").length, 1);
  assert.equal(calls.length, 1);
});

it("retains an uncertain network outcome and refuses to automatically resend", async () => {
  adapter.publishPost = async () => { calls.push("attempt"); throw new Error("Timeout after send"); };
  const intent = await service.prepare({ content: "Post" });
  await assert.rejects(() => service.confirm(intent.confirmationId), { code: "publish_outcome_uncertain" });
  assert.equal((await state.getPublishIntent(intent.confirmationId)).status, "uncertain");
  assert.equal((await state.listHistory()).length, 0);
  await assert.rejects(() => service.confirm(intent.confirmationId), { code: "used_confirmation_id" });
  assert.equal(calls.length, 1);
});

it("keeps the remote response when history writing fails", async () => {
  state.appendHistoryEntry = async () => { throw new Error("Disk full"); };
  const intent = await service.prepare({ content: "Post" });
  await assert.rejects(() => service.confirm(intent.confirmationId), { code: "publish_history_write_failed" });
  const saved = await state.getPublishIntent(intent.confirmationId);
  assert.equal(saved.status, "published");
  assert.equal(saved.result.id, "post-1");
  await assert.rejects(() => service.confirm(intent.confirmationId), { code: "used_confirmation_id" });
});

it("includes article URL in the exact prepared text and explains metadata limits", async () => {
  const intent = await service.prepare({ content: "Read this", postOptions: {
    article: { source: "https://example.com/?a=b", title: "Title", description: "Desc" }
  } });
  assert.equal(intent.content, "Read this\n\nhttps://example.com/?a=b");
  assert.ok(intent.warnings.length);
  await service.confirm(intent.confirmationId);
  assert.equal(calls[0].content, intent.content);
});

it("uploads a local image and sends its public URL", async () => {
  const file = path.join(dir, "image.png");
  await fs.writeFile(file, "image");
  const order = [];
  adapter.uploadMedia = async received => { assert.equal(received, file); order.push("upload"); return { url: "https://media.example/image.png" }; };
  const publish = adapter.publishPost;
  adapter.publishPost = async input => { order.push("publish"); return publish(input); };
  const intent = await service.prepare({ content: "Image", postOptions: { image: { path: file, altText: "Description" } } });
  assert.ok(intent.warnings.length);
  await service.confirm(intent.confirmationId);
  assert.deepEqual(order, ["upload", "publish"]);
  assert.deepEqual(calls[0].options.imageUrls, ["https://media.example/image.png"]);
});

it("refuses an image changed after prepare without consuming confirmation", async () => {
  const file = path.join(dir, "image.png");
  await fs.writeFile(file, "original");
  const intent = await service.prepare({ content: "Image", postOptions: { image: { path: file } } });
  await fs.writeFile(file, "modified");
  await assert.rejects(() => service.confirm(intent.confirmationId), { code: "image_changed" });
  assert.equal((await state.getPublishIntent(intent.confirmationId)).status, "prepared");
  assert.equal(calls.length, 0);
});

it("records upload failure without trying to publish", async () => {
  const file = path.join(dir, "image.png");
  await fs.writeFile(file, "image");
  adapter.uploadMedia = async () => { throw new Error("Upload failed"); };
  const intent = await service.prepare({ content: "Image", postOptions: { image: { path: file } } });
  await assert.rejects(() => service.confirm(intent.confirmationId), { code: "publish_failed" });
  assert.equal((await state.getPublishIntent(intent.confirmationId)).status, "failed");
  assert.equal(calls.length, 0);
});

it("schedules with the prepared datetime and timezone", async () => {
  const scheduledFor = new Date(Date.now() + 86400000).toISOString();
  const intent = await service.prepare({ content: "Later", scheduledFor, timezone: "America/Sao_Paulo" });
  const result = await service.confirm(intent.confirmationId);
  assert.equal(result.status, "scheduled");
  assert.deepEqual(calls[0].options, { scheduledFor, timezone: "America/Sao_Paulo" });
});

it("rejects invalid or past schedules and invalid timezones", async () => {
  for (const scheduledFor of ["yesterday", "2020-01-01T00:00:00Z", "2099-01-01T00:00:00"]) {
    await assert.rejects(() => service.prepare({ content: "Post", scheduledFor }), { code: "invalid_schedule" });
  }
  await assert.rejects(() => service.prepare({ content: "Post", timezone: "Not/AZone" }), { code: "invalid_timezone" });
  assert.equal(calls.length, 0);
});
