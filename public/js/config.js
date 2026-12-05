/**
 * Central application configuration constants.
 */
export const APP_NAME = "OMR Practice";
export const APP_TAGLINE = "Offline-first OMR answer sheet simulator";

export const SESSION_STORAGE_KEY = "omr_session_v1";
export const HISTORY_STORAGE_KEY = "omr_history_v1";
export const PREFS_STORAGE_KEY = "omr_prefs_v1";
export const TAB_CHANNEL_NAME = "omr_practice_tab_sync_v1";

export const SCHEMA_VERSION = 2;
export const MAX_QUESTIONS = 250;
export const QUESTIONS_PER_BLOCK = 25;
export const OPTION_LETTERS = ["A", "B", "C", "D", "E"];
export const QTIME_MAX_STRETCH_MS = 10 * 60 * 1000; // 10 minutes cap per single stretch

/**
 * Phase 2 Cloud Sync (disabled by default for pure offline-first Phase 1).
 * To enable, set ENABLE_CLOUD_SYNC = true and populate FIREBASE_CONFIG.
 */
export const ENABLE_CLOUD_SYNC = false;

export const FIREBASE_CONFIG = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};
