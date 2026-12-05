import { SCHEMA_VERSION } from "./config.js";
import { migrateSession, saveSession, saveSessionDebounced, wipeAllSessionData } from "./storage.js";
import { generateUUID } from "./utils.js";

/**
 * Lightweight pub/sub store for the OMR session state (Schema v2).
 * Emits targeted change events so UI updates only the affected row/counter.
 */

function createEmptyState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    sessionId: null,
    phase: "setup",
    config: null,
    timing: {
      startedAt: null,
      endsAt: null,
      submittedAt: null,
      submitType: null,
      pausedAt: null,
      pausedTotalMs: 0
    },
    answers: {},
    flags: {},
    review: {},
    qtime: {},
    activeQ: null,
    activeSince: null,
    sync: {
      dirty: false,
      lastSyncedAt: null
    }
  };
}

let state = createEmptyState();
let readOnlyMode = false;
const listeners = new Set();

function emit(eventType, payload = {}) {
  for (const listener of listeners) {
    listener(state, eventType, payload);
  }
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getState() {
  return state;
}

export function isReadOnly() {
  return readOnlyMode;
}

export function setReadOnly(flag) {
  readOnlyMode = Boolean(flag);
  emit("readonly", { readOnly: readOnlyMode });
}

export function hydrateState(savedState) {
  const migrated = migrateSession(savedState);
  state = migrated || createEmptyState();
  emit("hydrate", { state });
}

export function startExam(config) {
  const now = Date.now();
  const answers = {};
  for (let i = 1; i <= config.totalQuestions; i += 1) {
    answers[String(i)] = null;
  }

  state = {
    schemaVersion: SCHEMA_VERSION,
    sessionId: generateUUID(),
    phase: "exam",
    config: { ...config },
    timing: {
      startedAt: now,
      endsAt: config.unlimited ? null : now + config.durationMs,
      submittedAt: null,
      submitType: null,
      pausedAt: null,
      pausedTotalMs: 0
    },
    answers,
    flags: {},
    review: {},
    qtime: {},
    activeQ: null,
    activeSince: null,
    sync: {
      dirty: true,
      lastSyncedAt: null
    }
  };

  saveSession(state);
  emit("phase", { phase: "exam" });
}

export function setAnswer(questionNumber, optionLetter) {
  if (readOnlyMode || state.phase !== "exam" || state.timing.pausedAt !== null) return;
  const key = String(questionNumber);
  const current = state.answers[key] || null;
  const next = current === optionLetter ? null : optionLetter;

  state.answers[key] = next;
  state.sync.dirty = true;
  saveSession(state);
  emit("answer", { q: questionNumber, value: next });
}

export function toggleFlag(questionNumber) {
  if (readOnlyMode || state.phase !== "exam" || state.timing.pausedAt !== null) return;
  const key = String(questionNumber);
  const next = !state.flags[key];
  if (next) {
    state.flags[key] = true;
  } else {
    delete state.flags[key];
  }
  state.sync.dirty = true;
  saveSession(state);
  emit("flag", { q: questionNumber, flagged: next });
}

export function setActiveQuestionState(activeQ, activeSince, qtimePatch = null) {
  if (readOnlyMode || state.phase !== "exam") return;
  if (qtimePatch) {
    const { q, deltaMs } = qtimePatch;
    const key = String(q);
    state.qtime[key] = (Number(state.qtime[key]) || 0) + deltaMs;
  }
  state.activeQ = activeQ;
  state.activeSince = activeSince;
  state.sync.dirty = true;
  saveSessionDebounced(state, 150);
  emit("qtime", { activeQ, activeSince });
}

/**
 * Unlimited mode only: idempotent pause.
 */
export function startPause() {
  if (readOnlyMode || state.phase !== "exam" || !state.config?.unlimited) return false;
  if (state.timing.pausedAt !== null) return false;
  state.timing.pausedAt = Date.now();
  state.sync.dirty = true;
  saveSession(state);
  emit("pause", { paused: true });
  return true;
}

/**
 * Unlimited mode only: idempotent resume.
 */
export function resumePause() {
  if (readOnlyMode || state.phase !== "exam" || !state.config?.unlimited) return false;
  if (state.timing.pausedAt === null) return false;
  const now = Date.now();
  state.timing.pausedTotalMs = (Number(state.timing.pausedTotalMs) || 0) + Math.max(0, now - state.timing.pausedAt);
  state.timing.pausedAt = null;
  state.sync.dirty = true;
  saveSession(state);
  emit("pause", { paused: false });
  return true;
}

export function setReview(questionNumber, mark) {
  if (readOnlyMode || state.phase !== "review") return;
  const key = String(questionNumber);
  if (!state.answers[key]) return;

  const current = state.review[key] || null;
  const next = current === mark ? null : mark;
  if (next) {
    state.review[key] = next;
  } else {
    delete state.review[key];
  }
  state.sync.dirty = true;
  saveSession(state);
  emit("review", { q: questionNumber, value: next });
}

/**
 * Idempotent submit transition from exam -> review.
 * Finalizes pause duration if paused in Unlimited mode.
 * @param {"manual"|"auto"} submitType
 * @returns {boolean} true if transition happened, false if already submitted
 */
export function submitExam(submitType = "manual") {
  if (state.phase !== "exam" || state.timing.submittedAt !== null) {
    return false;
  }
  const now = Date.now();
  if (state.config?.unlimited && state.timing.pausedAt !== null) {
    state.timing.pausedTotalMs =
      (Number(state.timing.pausedTotalMs) || 0) + Math.max(0, now - state.timing.pausedAt);
    state.timing.pausedAt = null;
  }

  state.activeSince = null;
  state.phase = "review";
  state.timing.submittedAt = now;
  state.timing.submitType = submitType;
  state.sync.dirty = true;
  saveSession(state);
  emit("phase", { phase: "review", submitType });
  return true;
}

export function markSynced(timestamp = Date.now()) {
  if (!state.sessionId) return;
  state.sync.dirty = false;
  state.sync.lastSyncedAt = timestamp;
  saveSession(state);
  emit("sync", { dirty: false, lastSyncedAt: timestamp });
}

export async function resetSession() {
  await wipeAllSessionData();
  state = createEmptyState();
  readOnlyMode = false;
  emit("phase", { phase: "setup" });
}
