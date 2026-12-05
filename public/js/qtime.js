import { QTIME_MAX_STRETCH_MS } from "./config.js";
import { flushPendingSessionSave } from "./storage.js";
import { getState, isReadOnly, setActiveQuestionState } from "./store.js";

/**
 * Per-question time tracking (timestamp-based, zero intervals).
 * Caps any single stretch at QTIME_MAX_STRETCH_MS (10 min).
 */

function computeCappedDelta(activeSince, now = Date.now()) {
  if (typeof activeSince !== "number" || !Number.isFinite(activeSince)) return 0;
  const raw = Math.max(0, now - activeSince);
  return Math.min(raw, QTIME_MAX_STRETCH_MS);
}

export function setActiveQuestion(q) {
  if (isReadOnly()) return;
  const state = getState();
  if (state.phase !== "exam" || state.timing.pausedAt !== null) return;

  const now = Date.now();
  let patch = null;

  if (state.activeQ !== null && state.activeSince !== null) {
    const deltaMs = computeCappedDelta(state.activeSince, now);
    if (deltaMs > 0) {
      patch = { q: state.activeQ, deltaMs };
    }
  }

  setActiveQuestionState(q, now, patch);
}

export function pauseQuestionTracking(flushToStorageImmediately = false) {
  if (isReadOnly()) return;
  const state = getState();
  if (state.phase !== "exam") return;

  if (state.activeQ !== null && state.activeSince !== null) {
    const deltaMs = computeCappedDelta(state.activeSince, Date.now());
    setActiveQuestionState(
      state.activeQ,
      null,
      deltaMs > 0 ? { q: state.activeQ, deltaMs } : null
    );
  }
  if (flushToStorageImmediately) {
    flushPendingSessionSave();
  }
}

export function resumeQuestionTracking() {
  if (isReadOnly()) return;
  const state = getState();
  if (state.phase !== "exam" || state.timing.pausedAt !== null) return;

  if (state.activeQ !== null && state.activeSince === null) {
    setActiveQuestionState(state.activeQ, Date.now(), null);
  }
}

let trackingListenersAttached = false;

function handleVisibilityChange() {
  if (document.visibilityState === "hidden") {
    pauseQuestionTracking(true);
  } else if (document.visibilityState === "visible") {
    resumeQuestionTracking();
  }
}

function handlePageHide() {
  pauseQuestionTracking(true);
}

export function attachQuestionTimeListeners() {
  if (trackingListenersAttached) return;
  trackingListenersAttached = true;
  document.addEventListener("visibilitychange", handleVisibilityChange);
  window.addEventListener("pagehide", handlePageHide);
  window.addEventListener("beforeunload", handlePageHide);
}

export function detachQuestionTimeListeners() {
  if (!trackingListenersAttached) return;
  trackingListenersAttached = false;
  document.removeEventListener("visibilitychange", handleVisibilityChange);
  window.removeEventListener("pagehide", handlePageHide);
  window.removeEventListener("beforeunload", handlePageHide);
}
