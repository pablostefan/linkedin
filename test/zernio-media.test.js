import { it, mock, afterEach } from "node:test";
import assert from "node:assert/strict";
import childProcess from "node:child_process";
import { publishPost, uploadMedia, listPosts } from "../src/integrations/zernio.js";
afterEach(() => mock.restoreAll());
it("uploads local media through CLI before creating a post", async () => {
  const commands = [];
  mock.method(childProcess, "execFile", (command, args, options, callback) => {
    assert.equal(command, "npx");
    assert.equal(options.shell, false);
    assert.ok(options.timeout > 0);
    commands.push(args);
    callback(null, JSON.stringify(args[1] === "media:upload" ? { url: "https://media.example/image.png" } : { post: { _id: "p1" } }), "");
  });
  await publishPost({ content: "Post", accountId: "account", options: { imagePaths: ["/tmp/image with spaces.png"] } });
  assert.deepEqual(commands[0], ["zernio", "media:upload", "/tmp/image with spaces.png"]);
  assert.deepEqual(commands[1].slice(-2), ["--media", "https://media.example/image.png"]);
});
it("rejects an upload response without a URL", async () => {
  mock.method(childProcess, "execFile", (_command, _args, _options, callback) => callback(null, '{"success":true}', ""));
  await assert.rejects(() => uploadMedia("/image.png"), { code: "invalid_upload_response" });
});
it("does not accept non-JSON stdout or an API error as publication success", async () => {
  for (const stdout of ["Unknown error", "{}", "[]", '{"success":false}', '{"error":"failed"}']) {
    mock.restoreAll();
    mock.method(childProcess, "execFile", (_command, _args, _options, callback) => callback(null, stdout, ""));
    await assert.rejects(() => publishPost({ content: "Post", accountId: "account" }), { code: "invalid_publish_response" });
  }
});
it("lists published posts with page parameters through the shared runner", async () => {
  const stub = mock.method(childProcess, "execFile", (_command, _args, _options, callback) => callback(null, '{"posts":[]}', ""));
  await listPosts({ page: 3, limit: 25 });
  assert.deepEqual(stub.mock.calls[0].arguments[1], ["zernio", "posts:list", "--status", "published", "--limit", "25", "--page", "3"]);
});
