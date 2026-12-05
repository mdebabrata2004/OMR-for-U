import { computeElapsedMs, formatTime } from "./utils.js";

/**
 * Timestamp-based exam timer + Screen Wake Lock manager.
 * Never decrements a counter; computes remaining/elapsed from epoch ms.
 */

let intervalId = null;
let wakeLock = null;
let activeSessionId = null;
const warnedMilestones = new Set();

let callbacks = {
  onTick: () => {},
  onWarning: () => {},
  onExpire: () => {}
};

let currentConfig = null;
let currentTiming = null;

export async function acquireWakeLock() {
  try {
    if (
      "wakeLock" in navigator &&
      document.visibilityState === "visible" &&
      !wakeLock &&
      currentTiming?.pausedAt === null
    ) {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => {
        wakeLock = null;
      });
    }
  } catch {
    // Fail silently if unsupported or battery saver blocks Wake Lock
  }
}

export async function releaseWakeLock() {
  try {
    if (wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch {
    wakeLock = null;
  }
}

function tick() {
  if (!currentConfig || !currentTiming) return;

  if (currentConfig.unlimited) {
    const isPaused = currentTiming.pausedAt !== null && currentTiming.pausedAt !== undefined;
    const elapsed = computeElapsedMs({ config: currentConfig, timing: currentTiming });
    callbacks.onTick({
      unlimited: true,
      paused: isPaused,
      display: formatTime(elapsed),
      remainingMs: null,
      severity: "normal"
    });
    return;
  }

  const remainingMs = currentTiming.endsAt - Date.now();
  if (remainingMs <= 0) {
    callbacks.onTick({
      unlimited: false,
      paused: false,
      display: "00:00",
      remainingMs: 0,
      severity: "red"
    });
    stopTimer();
    callbacks.onExpire();
    return;
  }

  let severity = "normal";
  if (remainingMs <= 60 * 1000) {
    severity = "red";
    if (!warnedMilestones.has("1m")) {
      warnedMilestones.add("1m");
      callbacks.onWarning("1 minute remaining!");
    }
  } else if (remainingMs <= 5 * 60 * 1000) {
    severity = "amber";
    if (!warnedMilestones.has("5m")) {
      warnedMilestones.add("5m");
      callbacks.onWarning("5 minutes remaining.");
    }
  } else if (remainingMs <= 10 * 60 * 1000) {
    severity = "amber";
    if (!warnedMilestones.has("10m")) {
      warnedMilestones.add("10m");
      callbacks.onWarning("10 minutes remaining.");
    }
  }

  callbacks.onTick({
    unlimited: false,
    paused: false,
    display: formatTime(remainingMs),
    remainingMs,
    severity
  });
}

function handleVisibilityChange() {
  if (document.visibilityState === "visible" && currentConfig && currentTiming) {
    tick();
    if (currentTiming.pausedAt === null) {
      acquireWakeLock();
    }
  }
}

export function startTimer(sessionState, handlers) {
  stopTimer(false);
  if (activeSessionId !== sessionState.sessionId) {
    warnedMilestones.clear();
    activeSessionId = sessionState.sessionId;
  }
  currentConfig = sessionState.config;
  currentTiming = sessionState.timing;
  callbacks = {
    onTick: handlers.onTick || (() => {}),
    onWarning: handlers.onWarning || (() => {}),
    onExpire: handlers.onExpire || (() => {})
  };

  // Pre-mark already-passed milestones on resume so user isn't spammed with old toasts
  if (!currentConfig.unlimited && currentTiming.endsAt) {
    const rem = currentTiming.endsAt - Date.now();
    if (rem <= 10 * 60 * 1000 && rem > 5 * 60 * 1000) warnedMilestones.add("10m");
    if (rem <= 5 * 60 * 1000 && rem > 60 * 1000) {
      warnedMilestones.add("10m");
      warnedMilestones.add("5m");
    }
    if (rem <= 60 * 1000) {
      warnedMilestones.add("10m");
      warnedMilestones.add("5m");
      warnedMilestones.add("1m");
    }
  }

  document.addEventListener("visibilitychange", handleVisibilityChange);
  if (currentTiming.pausedAt === null) {
    acquireWakeLock();
  }
  tick();
  intervalId = window.setInterval(tick, 250);
}

export function updateTimerTiming(timing) {
  currentTiming = timing;
  if (timing.pausedAt !== null) {
    releaseWakeLock();
  } else {
    acquireWakeLock();
  }
  tick();
}

export function stopTimer(clearSession = true) {
  if (intervalId !== null) {
    window.clearInterval(intervalId);
    intervalId = null;
  }
  document.removeEventListener("visibilitychange", handleVisibilityChange);
  releaseWakeLock();
  currentConfig = null;
  currentTiming = null;
  if (clearSession) {
    activeSessionId = null;
    warnedMilestones.clear();
  }
}
