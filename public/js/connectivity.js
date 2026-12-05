/**
 * Verifies real network connectivity using a lightweight same-origin ping
 * because navigator.onLine can report false positives.
 */

let isOnline = typeof navigator !== "undefined" ? navigator.onLine : true;
const listeners = new Set();
let verifyInFlight = null;

function notify() {
  for (const cb of listeners) {
    cb(isOnline);
  }
}

export async function verifyConnectivity() {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    if (isOnline !== false) {
      isOnline = false;
      notify();
    }
    return false;
  }

  if (verifyInFlight) return verifyInFlight;

  verifyInFlight = (async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3000);
    try {
      const res = await fetch(`/ping.txt?_=${Date.now()}`, {
        method: "GET",
        cache: "no-store",
        signal: controller.signal
      });
      const ok = res.ok;
      if (isOnline !== ok) {
        isOnline = ok;
        notify();
      }
      return ok;
    } catch {
      if (isOnline !== false) {
        isOnline = false;
        notify();
      }
      return false;
    } finally {
      window.clearTimeout(timer);
      verifyInFlight = null;
    }
  })();

  return verifyInFlight;
}

export function getOnlineStatus() {
  return isOnline;
}

export function onConnectivityChange(cb) {
  listeners.add(cb);
  cb(isOnline);
  return () => listeners.delete(cb);
}

export function initConnectivity() {
  window.addEventListener("online", () => {
    verifyConnectivity();
  });
  window.addEventListener("offline", () => {
    isOnline = false;
    notify();
  });
  verifyConnectivity();
}
