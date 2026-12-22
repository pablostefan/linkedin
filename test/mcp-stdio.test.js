import { it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
it("boots the actual MCP executable and persists data across stdio processes", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "linkedin-mcp-stdio-"));
  const clients = [];
  const boot = async () => {
    const client = new Client({ name: "stdio-test", version: "1" });
    const transport = new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL("../src/index.js", import.meta.url))], env: { ...process.env, LOCAL_DATA_DIR: dir }, stderr: "pipe" });
    await client.connect(transport);
    clients.push(client);
    return client;
  };
  try {
    const first = await boot();
    assert.equal(first.getServerVersion().name, "linkedin-publishing-mcp");
    const second = await boot();
    const responses = await Promise.all(Array.from({ length: 8 }, (_, i) => (i % 2 ? first : second).callTool({ name: "draft_create", arguments: { content: `Post ${i}` } })));
    assert.ok(responses.every(r => !r.isError));
    await first.close();
    const restarted = await boot();
    const listed = await restarted.callTool({ name: "draft_list", arguments: {} });
    assert.equal(listed.structuredContent.result.length, 8);
  } finally {
    for (const client of clients) await client.close();
    await fs.rm(dir, { recursive: true, force: true });
  }
});
