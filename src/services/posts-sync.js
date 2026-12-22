import { writeJsonFileAtomically } from "../storage/files.js";
export async function syncPosts({ config, adapter }) {
  const first = await adapter.listPosts({ page: 1, limit: 100 });
  const pages = first.pagination?.pages ?? 1;
  if (!Array.isArray(first.posts) || !Number.isInteger(pages) || pages < 0) throw new Error("Invalid posts response.");
  const posts = [...first.posts];
  for (let page = 2; page <= pages; page++) {
    const result = await adapter.listPosts({ page, limit: 100 });
    if (!Array.isArray(result.posts)) throw new Error(`Invalid posts response on page ${page}.`);
    posts.push(...result.posts);
  }
  const output = { synced_at: new Date().toISOString(), total: posts.length, posts };
  await writeJsonFileAtomically(config.postsFilePath, output);
  return output;
}
