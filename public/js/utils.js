/**
 * Shared utility functions (pure, zero side effects where possible).
 */

export function generateUUID() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Formats milliseconds into HH:MM:SS or MM:SS.
 * @param {number} ms
 * @returns {string}
 */
export function formatTime(ms) {
  const safeMs = Math.max(0, ms);
  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

/**
 * Formats duration in a human-friendly short string like "1h 12m 05s".
 * @param {number} ms
 * @returns {string}
 */
export function formatDurationHuman(ms) {
  const safeMs = Math.max(0, ms);
  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }
  return `${seconds}s`;
}

/**
 * Formats per-question time as "m:ss" (when >= 60s) or "Ns" (when < 60s).
 * @param {number} ms
 * @returns {string}
 */
export function formatQuestionTime(ms) {
  const totalSeconds = Math.max(0, Math.round((ms || 0) / 1000));
  if (totalSeconds < 60) {
    return `${totalSeconds}s`;
  }
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/**
 * Subtle haptic feedback when supported.
 * @param {number} ms
 */
export function triggerHaptic(ms = 10) {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(ms);
    }
  } catch {
    // Ignore unsupported or blocked vibrate calls
  }
}

/**
 * Rounds floating point score cleanly to 2 decimal places.
 * @param {number} num
 * @returns {number}
 */
export function roundScore(num) {
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

/**
 * Computes elapsed exam time in ms, excluding paused duration in Unlimited mode.
 * @param {object} state
 * @param {number} now
 * @returns {number}
 */
export function computeElapsedMs(state, now = Date.now()) {
  if (!state?.timing?.startedAt) return 0;
  const endPoint = state.timing.submittedAt || state.timing.pausedAt || now;
  const pausedTotal = Number(state.timing.pausedTotalMs) || 0;
  let elapsed = Math.max(0, endPoint - state.timing.startedAt - pausedTotal);
  if (!state.config?.unlimited && state.config?.durationMs && elapsed > state.config.durationMs) {
    elapsed = state.config.durationMs;
  }
  return elapsed;
}

/**
 * Computes live review statistics from the current session state.
 * @param {object} state
 */
export function computeReviewStats(state) {
  const total = state.config.totalQuestions;
  const marksPerQ = Number(state.config.marksPerQ) || 1;
  const negativeMark = Number(state.config.negativeMark) || 0;

  let answered = 0;
  let skipped = 0;
  let flagged = 0;
  let correct = 0;
  let wrong = 0;
  let unchecked = 0;
  let answeredTimeSumMs = 0;

  for (let q = 1; q <= total; q += 1) {
    const key = String(q);
    const ans = state.answers[key] || null;
    if (state.flags[key]) {
      flagged += 1;
    }
    if (!ans) {
      skipped += 1;
      continue;
    }
    answered += 1;
    answeredTimeSumMs += Number(state.qtime?.[key]) || 0;
    const mark = state.review[key] || null;
    if (mark === "correct") {
      correct += 1;
    } else if (mark === "wrong") {
      wrong += 1;
    } else {
      unchecked += 1;
    }
  }

  const positiveMarks = roundScore(correct * marksPerQ);
  const penaltyMarks = roundScore(wrong * negativeMark);
  const score = roundScore(positiveMarks - penaltyMarks);
  const evaluated = correct + wrong;
  const accuracyPct = evaluated > 0 ? Math.round((correct / evaluated) * 100) : null;
  const accuracyDisplay = accuracyPct === null ? "-" : `${accuracyPct}%`;
  const timeTakenMs = computeElapsedMs(state);
  const avgTimePerAnsweredMs = answered > 0 ? Math.round(answeredTimeSumMs / answered) : 0;

  return {
    total,
    answered,
    skipped,
    flagged,
    correct,
    wrong,
    unchecked,
    evaluated,
    positiveMarks,
    penaltyMarks,
    score,
    accuracyPct: accuracyPct ?? 0,
    accuracyDisplay,
    timeTakenMs,
    avgTimePerAnsweredMs
  };
}
