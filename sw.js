/* FireCard service worker: precaches the app shell + QR libraries so the
   installed app opens offline after the first successful load. */
const CACHE = "firecard-v4";
const CORE = [
  "./",
  "./index.html",
  "./OM_TCard.html",
  "./manifest.json",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png"
];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Settle individually so one failed URL (e.g. CDN offline) cannot sink the install.
    await Promise.allSettled(CORE.map(url => cache.add(url)));
    self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  // Weather is live data: never serve it from cache.
  if (new URL(req.url).hostname === "api.open-meteo.com") return;
  // Update-check tracking file: always network, never cache-first stale.
  if (new URL(req.url).pathname.endsWith("/version.json")) return;

  if (req.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        const cache = await caches.open(CACHE);
        cache.put(req, res.clone());
        return res;
      } catch (err) {
        const cached = await caches.match("./OM_TCard.html", { ignoreSearch: true })
          || await caches.match("./index.html", { ignoreSearch: true });
        if (cached) return cached;
        throw err;
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
    const res = await fetch(req);
    const sameOrigin = new URL(req.url).origin === self.location.origin;
    if (res.ok && sameOrigin && (res.type === "basic" || res.type === "cors")) {
      const cache = await caches.open(CACHE);
      cache.put(req, res.clone());
    }
    return res;
  })());
});
