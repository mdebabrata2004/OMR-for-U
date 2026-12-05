import { SESSION_STORAGE_KEY, TAB_CHANNEL_NAME } from "./config.js";
import { initConnectivity, onConnectivityChange } from "./connectivity.js";
import { initRouter, setBackAttemptHandler, showScreen } from "./router.js";
import { loadSession, onStorageWarning } from "./storage.js";
import { getState, hydrateState, setReadOnly, subscribe } from "./store.js";
import { flushSyncQueue, initSync, scheduleSyncFlush } from "./sync.js";
import { initHomeScreen } from "./ui/home.js";
import { initOmrScreen } from "./ui/omr.js";
import { initReviewScreen } from "./ui/review.js";
import { showToast } from "./ui/toast.js";
import { generateUUID } from "./utils.js";

/**
 * Application entry point.
 * Coordinates store, router, offline Service Worker, multi-tab lock, and sync.
 */

const TAB_ID = generateUUID();

function updateStatusBadges(online, state) {
  const pills = document.querySelectorAll("[data-connectivity-pill]");
  for (const pill of pills) {
    pill.classList.remove("status-pill--online", "status-pill--offline", "status-pill--synced");
    if (!online) {
      pill.classList.add("status-pill--offline");
      pill.innerHTML = '<i class="bi bi-wifi-off" aria-hidden="true"></i><span>Offline - saved on device</span>';
    } else if (state.sessionId && state.sync.dirty) {
      pill.classList.add("status-pill--online");
      pill.innerHTML = '<i class="bi bi-wifi" aria-hidden="true"></i><span>Online - syncing…</span>';
    } else if (state.sessionId) {
      pill.classList.add("status-pill--synced");
      pill.innerHTML = '<i class="bi bi-cloud-check" aria-hidden="true"></i><span>Online - synced</span>';
    } else {
      pill.classList.add("status-pill--online");
      pill.innerHTML = '<i class="bi bi-wifi" aria-hidden="true"></i><span>Online</span>';
    }
  }
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;

  window.addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");

      if (reg.waiting) {
        promptSwUpdate(reg.waiting);
      }

      reg.addEventListener("updatefound", () => {
        const newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener("statechange", () => {
          if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
            promptSwUpdate(newWorker);
          }
        });
      });

      let refreshing = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!refreshing) {
          refreshing = true;
          window.location.reload();
        }
      });
    } catch (err) {
      console.warn("Service Worker registration failed:", err);
    }
  });
}

function promptSwUpdate(waitingWorker) {
  showToast("Update available", {
    durationMs: 0,
    actionLabel: "Refresh",
    onAction: () => {
      waitingWorker.postMessage({ type: "SKIP_WAITING" });
    }
  });
}

function setupMultiTabGuard(onExternalUpdate) {
  const banner = document.getElementById("readonly-banner");

  function enterReadOnly() {
    setReadOnly(true);
    if (banner) banner.hidden = false;
  }

  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel(TAB_CHANNEL_NAME);
    channel.postMessage({ type: "HELLO", tabId: TAB_ID, phase: getState().phase });

    channel.addEventListener("message", (event) => {
      const msg = event.data;
      if (!msg || msg.tabId === TAB_ID) return;
      if (msg.type === "HELLO" && getState().phase === "exam") {
        channel.postMessage({ type: "EXAM_ACTIVE", tabId: TAB_ID });
      } else if (msg.type === "EXAM_ACTIVE") {
        enterReadOnly();
      }
    });
  }

  // Fallback / secondary sync via storage event across tabs
  window.addEventListener("storage", (e) => {
    if (e.key === SESSION_STORAGE_KEY && e.newValue) {
      if (getState().phase === "exam" || getState().phase === "review") {
        enterReadOnly();
        onExternalUpdate();
      }
    }
  });
}

async function bootstrap() {
  initRouter();
  await initSync();

  const homeUI = initHomeScreen();
  const omrUI = initOmrScreen();
  const reviewUI = initReviewScreen();

  const storageBanner = document.getElementById("storage-warning-banner");
  const storageBannerText = document.getElementById("storage-warning-text");
  onStorageWarning((msg) => {
    if (storageBanner && storageBannerText) {
      storageBannerText.textContent = msg;
      storageBanner.hidden = false;
    }
  });

  setBackAttemptHandler(() => {
    omrUI.requestManualSubmit();
  });

  let currentOnline = navigator.onLine;
  onConnectivityChange((online) => {
    currentOnline = online;
    updateStatusBadges(online, getState());
    if (online) {
      flushSyncQueue();
    }
  });

  subscribe((state, eventType, payload) => {
    updateStatusBadges(currentOnline, state);

    if (eventType === "phase" || eventType === "hydrate") {
      showScreen(state.phase);
      if (state.phase === "setup") {
        omrUI.leave();
        homeUI.resetForm();
      } else if (state.phase === "exam") {
        omrUI.enter(state);
      } else if (state.phase === "review") {
        omrUI.leave();
        reviewUI.enter(state);
      }
      if (state.sync.dirty) scheduleSyncFlush();
      return;
    }

    if (eventType === "answer") {
      omrUI.onAnswer(payload.q, payload.value);
      scheduleSyncFlush();
    } else if (eventType === "flag") {
      omrUI.onFlag(payload.q, payload.flagged);
      scheduleSyncFlush();
    } else if (eventType === "pause") {
      omrUI.onPause(payload.paused);
      scheduleSyncFlush();
    } else if (eventType === "qtime") {
      scheduleSyncFlush();
    } else if (eventType === "review") {
      reviewUI.onReview(payload.q, payload.value);
      scheduleSyncFlush();
    }
  });

  setupMultiTabGuard(() => {
    const latest = loadSession();
    if (latest) hydrateState(latest);
  });

  // Auto-resume active exam or review if present on load
  const saved = loadSession();
  if (saved && (saved.phase === "exam" || saved.phase === "review")) {
    hydrateState(saved);
  } else {
    showScreen("setup");
  }

  initConnectivity();
  registerServiceWorker();
}

bootstrap();
