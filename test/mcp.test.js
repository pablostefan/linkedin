import { it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { ElicitRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { createLinkedInServer } from "../src/server.js";
import { createConfig } from "../src/config.js";

let dir, config, adapter, calls, connections;
beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "linkedin-mcp-"));
  config = createConfig({ LOCAL_DATA_DIR: dir });
  calls = [];
  connections = [];
  adapter = {
    async getStatus() { return { ok: true }; },
    async publishPost(input) { calls.push(input); return { id: "post-1" }; },
    async uploadMedia() { return { url: "https://media.example/image.png" }; },
    async listPosts() { return { posts: [{ id: "old-1" }], pagination: { pages: 1 } }; },
    async getAnalytics(input) { return { ...input, metrics: [] }; },
    async resolveMention() { return { mentionFormat: "@[Company](urn:li:organization:123)" }; }
  };
});
afterEach(async () => {
  for (const [client, server] of connections) { await client.close(); await server.close(); }
  await fs.rm(dir, { recursive: true, force: true });
});
async function connect(approval) {
  const server = createLinkedInServer({ config, adapter });
  const client = new Client({ name: "test-client", version: "1" }, { capabilities: approval ? { elicitation: { form: {} } } : {} });
  if (approval) client.setRequestHandler(ElicitRequestSchema, approval);
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  await client.connect(b);
  connections.push([client, server]);
  return client;
}
const invoke = (client, name, args = {}) => client.callTool({ name, arguments: args });
const result = response => response.structuredContent.result;
const errorCode = response => JSON.parse(response.content[0].text).code;
const accept = async () => ({ action: "accept", content: { approved: true } });

it("discovers all tools, six editorial prompts and documentation resources", async () => {
  const client = await connect();
  const { tools } = await client.listTools();
  assert.equal(tools.length, 13);
  assert.equal(tools.find(t => t.name === "draft_get").annotations.readOnlyHint, true);
  assert.equal(tools.find(t => t.name === "publish_confirm").annotations.openWorldHint, true);
  assert.equal((await client.listPrompts()).prompts.length, 6);
  assert.equal((await client.listResources()).resources.length, 3);
  assert.ok((await client.readResource({ uri: "linkedin://guides/publishing" })).contents[0].text.length > 100);
  const prompt = await client.getPrompt({ name: "linkedin_editor", arguments: { context: "Escrever sobre testes" } });
  assert.match(prompt.messages[1].content.text, /Escrever sobre testes/);
  assert.match(prompt.messages[0].content.text, /NÃO usar emojis/);
});
it("validates tool inputs and returns operational errors as isError", async () => {
  const client = await connect();
  const invalid = await invoke(client, "draft_create", { content: 123 });
  assert.equal(invalid.isError, true);
  const missing = await invoke(client, "draft_get", { draftId: "missing" });
  assert.equal(missing.isError, true);
  assert.equal(errorCode(missing), "draft_not_found");
});
it("creates and edits drafts with equals signs and preserves media", async () => {
  const client = await connect();
  const draft = result(await invoke(client, "draft_create", { content: "a=b=c", postOptions: { image: { path: "/tmp/image.png", altText: "Image" } } }));
  const updated = result(await invoke(client, "draft_update", { draftId: draft.draftId, content: "x=y" }));
  assert.equal(updated.content, "x=y");
  assert.deepEqual(updated.postOptions, draft.postOptions);
  const cleared = result(await invoke(client, "draft_update", { draftId: draft.draftId, postOptions: null }));
  assert.equal(cleared.postOptions, null);
  assert.equal(result(await invoke(client, "draft_list")).length, 1);
});
it("prepares a draft without calling Zernio and survives a new MCP connection", async () => {
  const client = await connect();
  const draft = result(await invoke(client, "draft_create", { content: "Approved text" }));
  const intent = result(await invoke(client, "publish_prepare", { draftId: draft.draftId }));
  assert.equal(intent.content, "Approved text");
  assert.equal(calls.length, 0);
  const second = await connect();
  assert.equal(result(await invoke(second, "publish_get", { confirmationId: intent.confirmationId })).content, "Approved text");
});
it("never publishes without elicitation even with a model-provided approval flag", async () => {
  const client = await connect();
  const intent = result(await invoke(client, "publish_prepare", { content: "Post" }));
  const denied = await invoke(client, "publish_confirm", { confirmationId: intent.confirmationId, confirmed: true });
  assert.equal(errorCode(denied), "human_approval_unavailable");
  assert.equal(calls.length, 0);
  assert.equal(result(await invoke(client, "publish_get", { confirmationId: intent.confirmationId })).status, "prepared");
});
it("publishes only after the client accepts the exact prepared content", async () => {
  let message;
  const client = await connect(async request => { message = request.params.message; return accept(); });
  const intent = result(await invoke(client, "publish_prepare", { content: "Approved a=b" }));
  const posted = result(await invoke(client, "publish_confirm", { confirmationId: intent.confirmationId }));
  assert.match(message, /Approved a=b/);
  assert.ok(message.includes(intent.delivery.accountId));
  assert.equal(posted.status, "published");
  assert.equal(calls[0].content, intent.content);
  assert.equal(result(await invoke(client, "history_list")).length, 1);
});
it("decline, cancel and unchecked approval do not consume the preparation", async () => {
  for (const response of [{ action: "decline" }, { action: "cancel" }, { action: "accept", content: { approved: false } }]) {
    const client = await connect(async () => response);
    const intent = result(await invoke(client, "publish_prepare", { content: "Post" }));
    assert.equal(errorCode(await invoke(client, "publish_confirm", { confirmationId: intent.confirmationId })), "human_approval_declined");
    assert.equal(result(await invoke(client, "publish_get", { confirmationId: intent.confirmationId })).status, "prepared");
  }
  assert.equal(calls.length, 0);
});
it("two approved clients cannot publish the same preparation twice", async () => {
  const first = await connect(accept), second = await connect(accept);
  const intent = result(await invoke(first, "publish_prepare", { content: "Once" }));
  const responses = await Promise.all([first, second].map(c => invoke(c, "publish_confirm", { confirmationId: intent.confirmationId })));
  assert.equal(responses.filter(r => !r.isError).length, 1);
  assert.equal(calls.length, 1);
});
it("requires human approval for deleting a draft", async () => {
  const client = await connect();
  const draft = result(await invoke(client, "draft_create", { content: "Delete this" }));
  assert.equal(errorCode(await invoke(client, "draft_delete", { draftId: draft.draftId })), "human_approval_unavailable");
  const approved = await connect(accept);
  assert.equal(result(await invoke(approved, "draft_delete", { draftId: draft.draftId })).deleted, true);
});
it("refuses to delete a draft changed while the approval form was open", async () => {
  const writer = await connect();
  const draft = result(await invoke(writer, "draft_create", { content: "Before" }));
  const deleter = await connect(async () => {
    await invoke(writer, "draft_update", { draftId: draft.draftId, content: "After" });
    return accept();
  });
  assert.equal(errorCode(await invoke(deleter, "draft_delete", { draftId: draft.draftId })), "draft_changed");
  assert.equal(result(await invoke(writer, "draft_get", { draftId: draft.draftId })).content, "After");
});
it("syncs the editorial resource and exposes analytics and mention resolution", async () => {
  const client = await connect();
  assert.equal(result(await invoke(client, "linkedin_status")).ok, true);
  assert.equal(result(await invoke(client, "posts_sync")).total, 1);
  assert.equal(JSON.parse((await client.readResource({ uri: "linkedin://posts/published" })).contents[0].text).posts[0].id, "old-1");
  assert.deepEqual(result(await invoke(client, "analytics_get", { limit: 5 })).metrics, []);
  assert.match(result(await invoke(client, "mention_resolve", { url: "https://linkedin.com/company/example" })).mentionFormat, /organization/);
});
it("refuses preparation changes made while the human approval form was open", async () => {
  const client = await connect(async () => {
    const file = config.publishIntentsFilePath;
    const store = JSON.parse(await fs.readFile(file, "utf8"));
    Object.values(store)[0].content = "Unapproved replacement";
    await fs.writeFile(file, JSON.stringify(store));
    return accept();
  });
  const intent = result(await invoke(client, "publish_prepare", { content: "Original approval" }));
  assert.equal(errorCode(await invoke(client, "publish_confirm", { confirmationId: intent.confirmationId })), "preparation_changed");
  assert.equal(calls.length, 0);
});
it("rejects expiration after the approval dialog without sending", async () => {
  const client = await connect(async () => {
    await new Promise(resolve => setTimeout(resolve, 40));
    return accept();
  });
  config.publishIntentTtlMs = 30;
  const intent = result(await invoke(client, "publish_prepare", { content: "Expiring" }));
  assert.equal(errorCode(await invoke(client, "publish_confirm", { confirmationId: intent.confirmationId })), "expired_confirmation_id");
  assert.equal(calls.length, 0);
});
