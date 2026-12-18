/* FireCard service worker: precaches the app shell (both pages are fully
   self-contained single files) so the installed app opens offline after the
   first successful load. CacheStorage is per-origin — and GitHub Pages
   project sites share an origin — so cleanup/matching below is scoped to
   this app's own "firecard-*" cache wherever possible. */
const CACHE = "firecard-v5";
const CACHE_PREFIX = "firecard-";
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
    // Settle individually so one failed URL (e.g. a missing icon) cannot sink
    // the install; "reload" bypasses the HTTP cache (GitHub Pages serves
    // max-age=600) so the precache reflects the origin, not a stale CDN copy.
    await Promise.allSettled(CORE.map(url => cache.add(new Request(url, { cache: "reload" }))));
    // The app page itself is NOT optional: if it could not be precached,
    // fail the install so any previous worker stays in charge instead of
    // activating a worker with no offline app to serve.
    if (!(await cache.match("./OM_TCard.html"))) throw new Error("FireCard precache: app shell missing");
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    // Only delete this app's superseded caches (see origin note above), and
    // settle individually so one failed delete cannot sink activation.
    await Promise.allSettled(
      keys.filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE).map(k => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Weather is live data: never serve it from cache.
  if (url.hostname === "api.open-meteo.com") return;
  // Update-check tracking file: always network, never cache-first stale.
  if (url.origin === self.location.origin && url.pathname.endsWith("/version.json")) return;

  if (req.mode === "navigate" || req.destination === "document") {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        // Only cache successful responses — caching a 404/500 (or a captive-
        // portal login page) under the app URL would poison the offline
        // fallback. Await the put (inside respondWith's lifetime, failures
        // swallowed) so it can't be lost to SW termination. Key is the
        // canonical URL without query/fragment: ?_refresh=… reloads must
        // overwrite the one clean entry, not pile up variants that
        // ignoreSearch matching might pick stale-first.
        if (res.ok) {
          try {
            const key = new URL(req.url);
            key.search = "";
            key.hash = "";
            const cache = await caches.open(CACHE);
            await cache.put(key.toString(), res.clone());
          } catch (e) { /* quota / Vary:* / redirected — navigation already succeeded */ }
        }
        return res;
      } catch (err) {
        // Offline: serve the cached copy of THIS document only. Falling back
        // to the app page for every failed navigation served the wrong
        // document for the landing page, test-data sheet and doc links.
        try {
          const cache = await caches.open(CACHE);
          const cached = await cache.match(req, { ignoreSearch: true });
          if (cached) return cached;
        } catch (e) { /* fall through to the network error */ }
        throw err;
      }
    })());
    return;
  }

  // Explicit cache-bypass subresource requests (the update check's page
  // scrape and force-refresh's reachability probe both fetch with
  // cache:"no-store") must hit the network — serving them cache-first
  // silently defeats the caller's intent. Navigations never reach here:
  // a hard reload's cache:"reload" is handled by the network-first branch.
  if (req.cache === "no-store" || req.cache === "reload") return;

  event.respondWith((async () => {
    let hit = null;
    try {
      // Own cache only: caches.match without a cacheName searches every
      // cache on this origin (shared with other GitHub Pages projects).
      hit = await caches.match(req, { ignoreSearch: true, cacheName: CACHE });
    } catch (e) { /* cache read failed — fall through to network */ }
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok && url.origin === self.location.origin) {
      try {
        const cache = await caches.open(CACHE);
        await cache.put(req, res.clone());
      } catch (e) { /* quota / Vary:* — the network response still stands */ }
    }
    return res;
  })());
});
