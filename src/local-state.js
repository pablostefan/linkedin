import { createDraftStore } from "./storage/drafts.js";
import { createIntentStore } from "./storage/publish-intents.js";
import { createHistoryStore } from "./storage/history.js";
export { DraftStoreCorruptedError } from "./storage/drafts.js";

export function createLocalState(config, options = {}) {
  return { ...createDraftStore(config), ...createIntentStore(config, options), ...createHistoryStore(config) };
}
