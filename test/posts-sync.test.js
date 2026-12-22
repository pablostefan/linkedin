import { it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createConfig } from "../src/config.js";
import { syncPosts } from "../src/services/posts-sync.js";
it("syncs all pages into LOCAL_DATA_DIR and preserves cache if a page fails", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "linkedin-sync-"));
  try {
    const config = createConfig({ LOCAL_DATA_DIR: dir });
    const pages = [];
    const adapter = { async listPosts({ page }) { pages.push(page); return { posts: [{ id: page }], pagination: { pages: 2 } }; } };
    const output = await syncPosts({ config, adapter });
    assert.deepEqual(pages, [1, 2]);
    assert.equal(output.total, 2);
    assert.deepEqual(JSON.parse(await fs.readFile(config.postsFilePath)), output);
    const original = await fs.readFile(config.postsFilePath, "utf8");
    adapter.listPosts = async ({ page }) => { if (page === 2) throw new Error("Network error"); return { posts: [], pagination: { pages: 2 } }; };
    await assert.rejects(() => syncPosts({ config, adapter }), /Network error/);
    assert.equal(await fs.readFile(config.postsFilePath, "utf8"), original);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});
