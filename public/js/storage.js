import { HISTORY_STORAGE_KEY, PREFS_STORAGE_KEY, SCHEMA_VERSION, SESSION_STORAGE_KEY } from "./config.js";

/**
 * Resilient storage layer with try/catch, schema v1->v2 migration,
 * debounced session saves (max 150ms), and in-memory fallback.
 */

let memorySessionFallback = null;
let memoryHistoryFallback = [];
let memoryPrefsFallback = { focusMode: false };
let storageDegraded = false;
let storageWarningMessage = "";
const warningListeners = new Set();
let saveDebounceTimer = null;
let pendingSaveState = null;

function notifyStorageWarning(msg) {
  storageDegraded = true;
  storageWarningMessage = msg;
  for (const cb of warningListeners) {
    cb(msg);
  }
}

export function onStorageWarning(cb) {
  warningListeners.add(cb);
  if (storageDegraded && storageWarningMessage) {
    cb(storageWarningMessage);
  }
  return () => warningListeners.delete(cb);
}

export function isStorageDegraded() {
  return storageDegraded;
}

function safeGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    notifyStorageWarning("Browser storage is unavailable. Using temporary in-memory storage.");
    return null;
  }
}

function safeSet(key, value) {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch (err) {
    const isQuota = err && (err.name === "QuotaExceededError" || err.code === 22);
    notifyStorageWarning(
      isQuota
        ? "Device storage is full. Changes are kept in memory for this tab only."
        : "Browser storage is blocked. Changes are kept in memory for this tab only."
    );
    return false;
  }
}

function safeRemove(key) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage removal errors
  }
}

/**
 * Migrates schemaVersion 1 (or partial v2) sessions safely to schemaVersion 2.
 * Never credits closed-tab time on resume (activeSince is reset to null).
 */
export function migrateSession(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (raw.schemaVersion !== 1 && raw.schemaVersion !== 2) return null;

  const timing = {
    startedAt: raw.timing?.startedAt ?? null,
    endsAt: raw.timing?.endsAt ?? null,
    submittedAt: raw.timing?.submittedAt ?? null,
    submitType: raw.timing?.submitType ?? null,
    pausedAt: raw.timing?.pausedAt ?? null,
    pausedTotalMs: typeof raw.timing?.pausedTotalMs === "number" ? raw.timing.pausedTotalMs : 0
  };

  // Migrate v1 pause fields if present
  if (raw.schemaVersion === 1 && raw.timing?.paused && timing.pausedAt === null) {
    const now = Date.now();
    const priorElapsed = raw.timing.pausedElapsedMs || 0;
    timing.startedAt = now - priorElapsed;
    timing.pausedAt = now;
    timing.pausedTotalMs = 0;
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    sessionId: raw.sessionId ?? null,
    phase: raw.phase || "setup",
    config: raw.config ? { ...raw.config } : null,
    timing,
    answers: { ...(raw.answers || {}) },
    flags: { ...(raw.flags || {}) },
    review: { ...(raw.review || {}) },
    qtime: { ...(raw.qtime || {}) },
    activeQ: typeof raw.activeQ === "number" ? raw.activeQ : null,
    // Never credit time while tab was closed
    activeSince: null,
    sync: {
      dirty: Boolean(raw.sync?.dirty),
      lastSyncedAt: raw.sync?.lastSyncedAt ?? null
    }
  };
}

export function loadSession() {
  const raw = safeGet(SESSION_STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      const migrated = migrateSession(parsed);
      if (migrated) {
        memorySessionFallback = migrated;
        return migrated;
      }
    } catch {
      // Corrupt JSON; ignore and return fallback
    }
  }
  return memorySessionFallback;
}

export function saveSession(state) {
  if (saveDebounceTimer !== null) {
    window.clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
  }
  pendingSaveState = null;
  memorySessionFallback = state;
  return safeSet(SESSION_STORAGE_KEY, JSON.stringify(state));
}

export function saveSessionDebounced(state, delayMs = 150) {
  memorySessionFallback = state;
  pendingSaveState = state;
  if (saveDebounceTimer !== null) {
    window.clearTimeout(saveDebounceTimer);
  }
  saveDebounceTimer = window.setTimeout(() => {
    saveDebounceTimer = null;
    if (pendingSaveState) {
      const target = pendingSaveState;
      pendingSaveState = null;
      safeSet(SESSION_STORAGE_KEY, JSON.stringify(target));
    }
  }, delayMs);
}

export function flushPendingSessionSave() {
  if (saveDebounceTimer !== null) {
    window.clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
  }
  if (pendingSaveState) {
    const target = pendingSaveState;
    pendingSaveState = null;
    safeSet(SESSION_STORAGE_KEY, JSON.stringify(target));
  }
}

/**
 * Wipes all active session data from localStorage, sessionStorage,
 * IndexedDB (session stores), and in-memory fallback.
 * Does NOT touch omr_history_v1 or omr_prefs_v1.
 */
export async function wipeAllSessionData() {
  if (saveDebounceTimer !== null) {
    window.clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
  }
  pendingSaveState = null;
  memorySessionFallback = null;
  safeRemove(SESSION_STORAGE_KEY);

  try {
    window.sessionStorage.clear();
  } catch {
    // Ignore if sessionStorage is blocked
  }

  try {
    if (typeof indexedDB !== "undefined" && typeof indexedDB.databases === "function") {
      const dbs = await indexedDB.databases();
      for (const db of dbs) {
        if (db && db.name && db.name.startsWith("omr_")) {
          indexedDB.deleteDatabase(db.name);
        }
      }
    }
  } catch {
    // Ignore IndexedDB enumeration errors on Safari/Firefox
  }
}

export function loadHistory() {
  const raw = safeGet(HISTORY_STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memoryHistoryFallback = parsed;
        return parsed;
      }
    } catch {
      // Ignore corrupt history
    }
  }
  return memoryHistoryFallback;
}

export function saveHistory(items) {
  memoryHistoryFallback = items;
  return safeSet(HISTORY_STORAGE_KEY, JSON.stringify(items));
}

export function appendHistory(entry) {
  const current = loadHistory();
  const next = [entry, ...current].slice(0, 50);
  saveHistory(next);
  return next;
}

export function deleteHistoryItem(id) {
  const current = loadHistory();
  const next = current.filter((item) => item.id !== id);
  saveHistory(next);
  return next;
}

export function loadPrefs() {
  const raw = safeGet(PREFS_STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        memoryPrefsFallback = { focusMode: Boolean(parsed.focusMode) };
        return memoryPrefsFallback;
      }
    } catch {
      // Ignore corrupt prefs
    }
  }
  return memoryPrefsFallback;
}

export function savePrefs(prefs) {
  memoryPrefsFallback = { ...memoryPrefsFallback, ...prefs };
  return safeSet(PREFS_STORAGE_KEY, JSON.stringify(memoryPrefsFallback));
}
