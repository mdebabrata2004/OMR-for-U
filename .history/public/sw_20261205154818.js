/* OMR Practice Service Worker - Offline-First App Shell */
const CACHE_NAME = "omr-cache-v3";

const PRECACHE_URLS = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/css/variables.css",
  "/css/base.css",
  "/css/home.css",
  "/css/omr.css",
  "/css/review.css",
  "/css/print.css",
  "/js/config.js",
  "/js/utils.js",
  "/js/storage.js",
  "/js/store.js",
  "/js/timer.js",
  "/js/qtime.js",
  "/js/connectivity.js",
  "/js/sync.js",
  "/js/sync-firebase.js",
  "/js/router.js",
  "/js/main.js",
  "/js/ui/modal.js",
  "/js/ui/toast.js",
  "/js/ui/home.js",
  "/js/ui/omr.js",
  "/js/ui/dashboard.js",
  "/js/ui/printReport.js",
  "/js/ui/review.js",
  "/assets/vendor/bootstrap/bootstrap.min.css",
  "/assets/vendor/bootstrap-icons/bootstrap-icons.min.css",
  "/assets/vendor/bootstrap-icons/fonts/bootstrap-icons.woff2",
  "/assets/vendor/bootstrap-icons/fonts/bootstrap-icons.woff",
  "/assets/icons/icon.svg",
  "/assets/icons/favicon-32.png",
  "/assets/icons/apple-touch-icon.png",
  "/assets/icons/icon-192.png",
  "/assets/icons/icon-512.png",
  "/assets/icons/icon-maskable-512.png"
];

/**
 * Ensures we never cache error pages (e.g. text/html returned for a .css/.js URL)
 * or opaque/non-OK responses.
 */
function isCacheableResponse(urlPathname, response) {
  if (!response || !response.ok || response.type === "opaque") {
    return false;
  }
  const contentType = (response.headers.get("Content-Type") || "").toLowerCase();
  if (urlPathname.endsWith(".css")) {
    return contentType.includes("text/css");
  }
  if (urlPathname.endsWith(".js")) {
    return contentType.includes("javascript");
  }
  if (urlPathname.endsWith(".html") || urlPathname === "/") {
    return contentType.includes("text/html");
  }
  return true;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        await Promise.all(
          PRECACHE_URLS.map(async (url) => {
            const res = await fetch(new Request(url, { cache: "reload" }));
            if (!isCacheableResponse(url, res)) {
              throw new Error(`Invalid precache response for ${url}: ${res.status} ${res.headers.get("Content-Type")}`);
            }
            await cache.put(url, res);
          })
        );
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept connectivity ping
  if (url.pathname === "/ping.txt") {
    return;
  }

  // Network-first with cache fallback for HTML / navigation requests
  if (request.mode === "navigate" || url.pathname === "/" || url.pathname === "/index.html") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (isCacheableResponse("/index.html", response)) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put("/index.html", copy));
          }
          return response;
        })
        .catch(() => caches.match("/index.html"))
    );
    return;
  }

  // Cache-first for static assets (ignoreSearch handles ?hash on icon fonts)
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached && isCacheableResponse(url.pathname, cached)) {
        return cached;
      }
      return fetch(request).then((response) => {
        if (isCacheableResponse(url.pathname, response)) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
