import { ENABLE_CLOUD_SYNC } from "./config.js";
import { getOnlineStatus } from "./connectivity.js";
import { getState, markSynced } from "./store.js";

/**
 * Pluggable sync adapter interface.
 * Phase 1 default: local-only no-op adapter that resolves true.
 * Phase 2 optional: Firebase Firestore adapter (js/sync-firebase.js).
 */
const defaultAdapter = {
  async push(_sessionState) {
    return true;
  }
};

let activeAdapter = defaultAdapter;
let flushTimer = null;
let flushing = false;

export async function initSync() {
  if (ENABLE_CLOUD_SYNC) {
    try {
      const mod = await import("./sync-firebase.js");
      if (mod && typeof mod.createFirebaseSyncAdapter === "function") {
        activeAdapter = await mod.createFirebaseSyncAdapter();
      }
    } catch (err) {
      console.warn("Cloud sync disabled or unavailable, falling back to local adapter.", err);
      activeAdapter = defaultAdapter;
    }
  }
}

export async function flushSyncQueue() {
  const state = getState();
  if (flushing || !state.sessionId || !state.sync.dirty) return false;
  if (!getOnlineStatus()) return false;

  flushing = true;
  try {
    const ok = await activeAdapter.push(state);
    if (ok) {
      markSynced(Date.now());
    }
    return ok;
  } catch {
    return false;
  } finally {
    flushing = false;
  }
}

export function scheduleSyncFlush() {
  if (flushTimer) window.clearTimeout(flushTimer);
  flushTimer = window.setTimeout(() => {
    flushSyncQueue();
  }, 400);
}
