// SHA HUB — offline cache (PWA)
// Network-first for everything same-origin, so firebase-config.js
// is always fresh when online (a stale placeholder config must
// never block the backend) and only used from cache offline.
const CACHE = "sha-hub-v14";
const ASSETS = ["./", "./index.html", "./manifest.json", "./icon.svg",
  "./firebase-config.js", "./firebase-backend.js",
  "./404.html", "./terms.html", "./refund-policy.html", "./privacy-policy.html", "./delivery-policy.html"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  // Never intercept cross-origin traffic (Firebase SDK/API calls).
  if (new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        // Never cache 404s: section URLs (/shop, /account) return the
        // 404.html redirect page, and caching it would break offline routing.
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request).then((hit) => hit || caches.match("./index.html")))
  );
});
