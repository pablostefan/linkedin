import childProcess from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export function runZernio(args) {
  return new Promise((resolve, reject) => {
    childProcess.execFile("npx", ["zernio", ...args], { shell: false, timeout: 120_000, maxBuffer: 4 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        const message = stderr?.trim() || error.message;
        const wrapped = new Error(`Zernio CLI failed: ${message}`);
        wrapped.code = "zernio_cli_error";
        wrapped.exitCode = error.code;
        wrapped.stderr = stderr;
        reject(wrapped);
        return;
      }

      try {
        resolve(JSON.parse(stdout));
      } catch {
        resolve({ raw: stdout.trim() });
      }
    });
  });
}

async function resolveApiKey() {
  if (process.env.ZERNIO_API_KEY) {
    return process.env.ZERNIO_API_KEY;
  }

  const configPath = path.join(os.homedir(), ".zernio", "config.json");
  try {
    const raw = await fs.readFile(configPath, "utf8");
    const parsed = JSON.parse(raw);
    if (typeof parsed.apiKey === "string" && parsed.apiKey.trim()) {
      return parsed.apiKey.trim();
    }
  } catch {
    // Fall through and return null.
  }

  return null;
}

function runZernioMentionResolve({ accountId, nameOrUrl, displayName, apiKey }) {
  return new Promise((resolve, reject) => {
    const endpoint = new URL(`https://zernio.com/api/v1/accounts/${accountId}/linkedin-mentions`);
    endpoint.searchParams.set("url", nameOrUrl);

    if (displayName) {
      endpoint.searchParams.set("displayName", displayName);
    }

    fetch(endpoint, {
      signal: AbortSignal.timeout(30_000),
      headers: {
        Authorization: `Bearer ${apiKey}`
      }
    })
      .then(async (response) => {
        const payload = await response.text();
        let parsedPayload = null;

        try {
          parsedPayload = JSON.parse(payload);
        } catch {
          parsedPayload = { raw: payload };
        }

        if (!response.ok) {
          const message = parsedPayload?.message || `LinkedIn mention resolve failed with status ${response.status}`;
          const wrapped = new Error(`Zernio mention resolve failed: ${message}`);
          wrapped.code = "zernio_mention_resolve_error";
          wrapped.status = response.status;
          wrapped.details = parsedPayload;
          reject(wrapped);
          return;
        }

        resolve(parsedPayload);
      })
      .catch((error) => {
        const wrapped = new Error(`Zernio mention resolve failed: ${error.message}`);
        wrapped.code = "zernio_mention_resolve_error";
        reject(wrapped);
      });
  });
}

function validatePublishOptions(options) {
  for (const field of ["organizationUrn", "firstComment", "disableLinkPreview", "altText"]) {
    if (options[field] !== undefined) throw Object.assign(new Error(`Zernio CLI does not support ${field}.`), { code: "unsupported_publish_option" });
  }
}

async function buildPublishArgs({ content, accountId, options }) {
  const args = ["posts:create", "--text", content, "--accounts", accountId];

  if (options.isDraft) {
    args.push("--draft");
  }

  if (options.scheduledFor) {
    args.push("--scheduledAt", options.scheduledFor);
  }

  if (options.timezone) {
    args.push("--timezone", options.timezone);
  }

  if (options.hashtags?.length) {
    args.push("--hashtags", options.hashtags.join(","));
  }

  if (options.tags?.length) {
    args.push("--tags", options.tags.join(","));
  }

  if ((options.imageUrls || options.imagePaths)?.length) {
    const urls = [];
    for (const item of options.imageUrls || options.imagePaths) {
      const url = /^https?:\/\//.test(item) ? item : (await uploadMedia(item)).url;
      if (url.includes(",")) throw new Error("Media URL must encode commas.");
      urls.push(url);
    }
    args.push("--media", urls.join(","));
  }

  return args;
}

function isInvalidPublishResponse(result) {
  return !result || typeof result !== "object" || Array.isArray(result) || Object.keys(result).length === 0 || result.raw !== undefined || result.success === false || result.error || result.post?.status === "failed";
}

export async function publishPost({ content, accountId, options = {} }) {
  validatePublishOptions(options);
  const args = await buildPublishArgs({ content, accountId, options });

  const result = await runZernio(args);
  if (isInvalidPublishResponse(result)) {
    throw Object.assign(new Error("Zernio returned an invalid or failed publication response."), { code: "invalid_publish_response" });
  }
  return result;
}

export async function getAnalytics({ accountId, profileId, options = {} }) {
  const args = ["analytics:posts", "--accountId", accountId, "--platform", "linkedin"];

  if (options.postId) {
    args.push("--postId", options.postId);
  }

  if (options.fromDate) {
    args.push("--fromDate", options.fromDate);
  }

  if (options.toDate) {
    args.push("--toDate", options.toDate);
  }

  if (options.limit) {
    args.push("--limit", String(options.limit));
  }

  if (options.sortBy) {
    args.push("--sortBy", options.sortBy);
  }

  if (profileId) {
    args.push("--profileId", profileId);
  }

  return runZernio(args);
}

export async function resolveMention({ accountId, nameOrUrl, displayName }) {
  const apiKey = await resolveApiKey();
  if (!apiKey) {
    const error = new Error("ZERNIO_API_KEY not found. Run `zernio auth:login` or set ZERNIO_API_KEY.");
    error.code = "zernio_missing_api_key";
    throw error;
  }

  return runZernioMentionResolve({ accountId, nameOrUrl, displayName, apiKey });
}

export async function getStatus() {
  return runZernio(["auth:check"]);
}

export async function uploadMedia(file) {
  const result = await runZernio(["media:upload", file]);
  if (!result?.url || !/^https?:\/\//.test(result.url)) {
    throw Object.assign(new Error("Zernio upload did not return a media URL."), { code: "invalid_upload_response" });
  }
  return result;
}
export function listPosts({ page = 1, limit = 100 } = {}) {
  return runZernio(["posts:list", "--status", "published", "--limit", String(limit), "--page", String(page)]);
}
