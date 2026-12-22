function normalizeOptionalString(value) {
  if (typeof value !== "string") {
    return null;
  }

  const normalizedValue = value.trim();
  return normalizedValue ? normalizedValue : null;
}

function isValidMentionUrn(urn) {
  return /^urn:li:(?:person|organization):[A-Za-z0-9_-]+$/.test(urn);
}

function normalizeMentions(rawMentions, errorCode) {
  if (rawMentions === undefined || rawMentions === null) {
    return null;
  }

  if (!Array.isArray(rawMentions)) {
    const error = new Error("Mentions must be provided as an array.");
    error.code = errorCode;
    throw error;
  }

  const mentions = rawMentions.map((mention) => {
    if (!mention || typeof mention !== "object") {
      const error = new Error("Each mention must be an object with name and urn.");
      error.code = errorCode;
      throw error;
    }

    const name = normalizeOptionalString(mention.name);
    const urn = normalizeOptionalString(mention.urn);
    const type = normalizeOptionalString(mention.type) || (urn?.startsWith("urn:li:organization:") ? "organization" : "person");

    if (!["person", "organization"].includes(type)) {
      const error = new Error("Mention type must be person or organization.");
      error.code = errorCode;
      throw error;
    }

    if (!name || !urn) {
      const error = new Error("Person mentions require both name and urn.");
      error.code = errorCode;
      throw error;
    }

    if (!isValidMentionUrn(urn) || !urn.startsWith(`urn:li:${type}:`)) {
      const error = new Error(`Invalid LinkedIn mention URN: ${urn}`);
      error.code = errorCode;
      throw error;
    }

    return { type, name, urn };
  });

  return mentions.length > 0 ? mentions : null;
}

export function normalizePostOptions(postOptions, errorCode) {
  if (!postOptions || typeof postOptions !== "object") {
    return null;
  }

  const articleSource = normalizeOptionalString(postOptions.article?.source);
  const articleTitle = normalizeOptionalString(postOptions.article?.title);
  const articleDescription = normalizeOptionalString(postOptions.article?.description);
  const articleThumbnailPath = normalizeOptionalString(postOptions.article?.thumbnailPath);
  const imagePath = normalizeOptionalString(postOptions.image?.path);
  const imageAltText = normalizeOptionalString(postOptions.image?.altText);
  const mentions = normalizeMentions(postOptions.mentions, errorCode);

  const hasArticle = [articleSource, articleTitle, articleDescription, articleThumbnailPath].some(Boolean);
  const hasImage = [imagePath, imageAltText].some(Boolean);
  const hasMentions = Array.isArray(mentions) && mentions.length > 0;

  if (!hasArticle && !hasImage && !hasMentions) {
    return null;
  }

  if (hasArticle && hasImage) {
    const error = new Error("Article preview and single image are mutually exclusive in this workflow.");
    error.code = errorCode;
    throw error;
  }

  if (hasArticle) {
    if (!articleSource || !articleTitle || !articleDescription) {
      const error = new Error("Article posts require source, title, and description.");
      error.code = errorCode;
      throw error;
    }

    return {
      article: {
        source: articleSource,
        title: articleTitle,
        description: articleDescription,
        thumbnailPath: articleThumbnailPath
      },
      ...(hasMentions ? { mentions } : {})
    };
  }

  if (!hasImage) {
    return {
      mentions
    };
  }

  if (!imagePath) {
    const error = new Error("Image posts require image.path.");
    error.code = errorCode;
    throw error;
  }

  return {
    image: {
      path: imagePath,
      altText: imageAltText
    },
    ...(hasMentions ? { mentions } : {})
  };
}


// Undefined fields mean "leave unchanged"; null explicitly removes post options.
export function mergePostOptions(existing, update) {
  if (update === undefined) return existing;
  if (update === null || !existing) return update;
  const defined = value => Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined));
  const next = { ...existing, ...defined(update) };
  for (const kind of ["article", "image"]) {
    if (update[kind]) next[kind] = { ...existing[kind], ...defined(update[kind]) };
  }
  if (update.image && !update.article) delete next.article;
  if (update.article && !update.image) delete next.image;
  return next;
}
