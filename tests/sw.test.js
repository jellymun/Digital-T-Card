// Service-worker simulation tests: runs sw.js in a vm sandbox with fake
// self/caches/fetch and drives install/activate/fetch events directly.
// Covers the hardening from the 0.3.12-dev SW review: no-store bypass,
// ok-only + awaited + canonical navigate caching, exact-document offline
// fallback, own-cache-only subresource matching, prefix-scoped activation
// cleanup, and install failing when the app shell can't precache.
const fs = require("fs");
const vm = require("vm");
const assert = require("assert");

const code = fs.readFileSync(require("path").join(__dirname, "..", "sw.js"), "utf8");
new vm.Script(code); // syntax check
const BASE = "https://firecard.test/Digital-T-Card/";

class FakeRequest {
  constructor(input, init = {}) {
    const raw = typeof input === "string" ? input : input.url;
    this.url = new URL(raw, BASE).href;
    this.method = init.method || input.method || "GET";
    this.mode = init.mode || input.mode || "cors";
    this.destination = init.destination || input.destination || "";
    this.cache = init.cache || input.cache || "";
  }
}

function resolveKey(req) {
  const raw = typeof req === "string" ? req : req.url;
  return new URL(raw, BASE).href;
}

class FakeCache {
  constructor(name, network) {
    this.name = name;
    this.network = network;
    this.map = new Map(); // url -> stored Response (never read directly)
  }
  async add(req) {
    const key = resolveKey(req);
    const res = await this.network(new FakeRequest(key));
    if (!res.ok) throw new Error("add failed " + res.status + " " + key);
    this.map.set(key, res.clone());
  }
  async put(req, res) {
    this.map.set(resolveKey(req), res.clone());
  }
  async match(req, { ignoreSearch = false } = {}) {
    const key = resolveKey(req);
    const wanted = ignoreSearch ? key.split("?")[0] : key;
    for (const [k, v] of this.map) {
      if ((ignoreSearch ? k.split("?")[0] : k) === wanted) return v.clone();
    }
    return undefined;
  }
  async keys() { return [...this.map.keys()].map(url => ({ url })); }
  async delete(req) { return this.map.delete(resolveKey(req)); }
}

function makeSw(network) {
  const listeners = {};
  const cachesByName = new Map();
  const cacheStorage = {
    async open(name) {
      if (!cachesByName.has(name)) cachesByName.set(name, new FakeCache(name, network));
      return cachesByName.get(name);
    },
    async keys() { return [...cachesByName.keys()]; },
    async delete(name) { return cachesByName.delete(name); },
    async match(req, { ignoreSearch = false, cacheName } = {}) {
      const names = cacheName ? [cacheName] : [...cachesByName.keys()];
      for (const n of names) {
        const c = cachesByName.get(n);
        if (!c) continue;
        const hit = await c.match(req, { ignoreSearch });
        if (hit) return hit;
      }
      return undefined;
    }
  };
  const selfObj = {
    location: { origin: "https://firecard.test", href: BASE + "sw.js" },
    skipWaitingCalls: 0,
    claimCalls: 0,
    addEventListener(ev, fn) { listeners[ev] = fn; },
    async skipWaiting() { this.skipWaitingCalls++; },
    clients: { async claim() { selfObj.claimCalls++; } }
  };
  const sandbox = {
    self: selfObj,
    caches: cacheStorage,
    fetch: network,
    Request: FakeRequest,
    Response,
    URL,
    console
  };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);

  async function fireInstall() {
    let p = null;
    listeners.install({ waitUntil(x) { p = x; } });
    await p;
  }
  async function fireActivate() {
    let p = null;
    listeners.activate({ waitUntil(x) { p = x; } });
    await p;
  }
  // Returns {handled:false} when the SW declined (no respondWith call), else
  // {handled:true, response} with network errors from respondWith rethrown.
  async function fireFetch(req) {
    let responded = null;
    listeners.fetch({ request: req, respondWith(x) { responded = x; } });
    if (!responded) return { handled: false };
    return { handled: true, response: await responded };
  }
  return { listeners, cachesByName, cacheStorage, selfObj, fireInstall, fireActivate, fireFetch };
}

const okPage = body => new Response(body, { status: 200, headers: { "Content-Type": "text/html" } });
const allOk = async req => okPage("BODY:" + new URL(req.url).pathname);

(async () => {
  // Install: precaches core, skipWaiting once shell present.
  {
    const sw = makeSw(allOk);
    await sw.fireInstall();
    const cache = await sw.cacheStorage.open("firecard-v5");
    assert.ok(await cache.match(BASE + "OM_TCard.html"), "install should precache app shell");
    assert.ok(await cache.match(BASE + "index.html"), "install should precache landing page");
    assert.strictEqual(sw.selfObj.skipWaitingCalls, 1);
    console.log("sw install precache OK");
  }
  // Install fails (no skipWaiting) when the app shell cannot precache.
  {
    const noShell = async req => new URL(req.url).pathname.endsWith("OM_TCard.html")
      ? new Response("nope", { status: 404 })
      : okPage("ok");
    const sw = makeSw(noShell);
    await assert.rejects(sw.fireInstall(), /app shell missing/, "install must fail without app shell");
    assert.strictEqual(sw.selfObj.skipWaitingCalls, 0, "failed install must not skipWaiting");
    console.log("sw install shell-required OK");
  }
  // Activate: deletes only firecard-* superseded caches, keeps other apps'.
  {
    const sw = makeSw(allOk);
    await sw.cacheStorage.open("firecard-v4");
    await sw.cacheStorage.open("firecard-v99");
    await sw.cacheStorage.open("otherapp-v1");
    await sw.fireInstall(); // creates firecard-v5
    await sw.fireActivate();
    const names = await sw.cacheStorage.keys();
    assert.deepStrictEqual(names.sort(), ["firecard-v5", "otherapp-v1"], "activate cleanup scope wrong: " + names);
    assert.strictEqual(sw.selfObj.claimCalls, 1);
    console.log("sw activate scoped cleanup OK");
  }
  // Subresource cache:"no-store" bypasses the SW entirely (respondWith never
  // called) even when a stale copy sits in cache.
  {
    const sw = makeSw(allOk);
    await sw.fireInstall();
    const cache = await sw.cacheStorage.open("firecard-v5");
    await cache.put(BASE + "probe.txt", new Response("STALE", { status: 200 }));
    const r = await sw.fireFetch(new FakeRequest(BASE + "probe.txt", { cache: "no-store" }));
    assert.strictEqual(r.handled, false, "no-store fetch must not be handled cache-first");
    console.log("sw no-store bypass OK");
  }
  // Navigate: non-ok responses are returned but NOT cached.
  {
    const notFound = async () => new Response("missing", { status: 404 });
    const sw = makeSw(notFound);
    await sw.fireInstall().catch(() => {}); // shell-required install fails; cache exists empty
    const cache = await sw.cacheStorage.open("firecard-v5");
    const r = await sw.fireFetch(new FakeRequest(BASE + "missing.html", { mode: "navigate", destination: "document" }));
    assert.strictEqual(r.response.status, 404);
    assert.strictEqual(await cache.match(BASE + "missing.html"), undefined, "404 navigation must not be cached");
    console.log("sw navigate no-cache-404 OK");
  }
  // Navigate: ok response cached under the canonical (query-free) key, and
  // the put has landed by the time respondWith resolves (awaited).
  {
    const sw = makeSw(allOk);
    await sw.fireInstall();
    const cache = await sw.cacheStorage.open("firecard-v5");
    const r = await sw.fireFetch(new FakeRequest(BASE + "OM_TCard.html?_refresh=123", { mode: "navigate", destination: "document" }));
    assert.strictEqual(r.response.status, 200);
    const hit = await cache.match(BASE + "OM_TCard.html");
    assert.ok(hit, "navigate should populate the canonical cache entry before resolving");
    const urls = (await cache.keys()).map(k => k.url);
    assert.ok(!urls.some(u => u.includes("_refresh")), "query variants must not be cached: " + urls);
    console.log("sw navigate canonical caching OK");
  }
  // Offline fallback: exact document served; unknown routes rethrow instead
  // of serving the wrong (app) document.
  {
    const sw = makeSw(allOk);
    await sw.fireInstall();
    const offline = async () => { throw new TypeError("Failed to fetch"); };
    // swap network by rebuilding with cache shared? simpler: new SW whose
    // cache we seed from the installed one (same cache object graph).
    const cache = await sw.cacheStorage.open("firecard-v5");
    const sw2 = makeSw(offline);
    sw2.cachesByName.set("firecard-v5", cache);
    // cache.add uses its captured network only during install; match/put fine.
    const r = await sw2.fireFetch(new FakeRequest(BASE + "OM_TCard.html?_refresh=9", { mode: "navigate", destination: "document" }));
    assert.strictEqual(r.response.status, 200, "offline app navigation should serve cached shell");
    await assert.rejects(
      sw2.fireFetch(new FakeRequest(BASE + "unknown-route.html", { mode: "navigate", destination: "document" })),
      /Failed to fetch/,
      "offline unknown route must not serve the app document"
    );
    console.log("sw offline fallback OK");
  }
  // Subresources: own-cache only (other origin caches ignored), miss goes to
  // network and populates own cache.
  {
    let networkHits = 0;
    const net = async req => { networkHits++; return okPage("NET:" + new URL(req.url).pathname); };
    const sw = makeSw(net);
    await sw.fireInstall();
    const other = await sw.cacheStorage.open("otherapp-v1");
    await other.put(BASE + "icons/icon-192.png", new Response("OTHERAPP", { status: 200 }));
    const hit = await sw.fireFetch(new FakeRequest(BASE + "icons/icon-192.png", { destination: "image" }));
    assert.ok((await hit.response.text()).startsWith("NET:"), "subresource must ignore other apps' caches");
    const own = await sw.cacheStorage.open("firecard-v5");
    assert.ok(await own.match(BASE + "icons/icon-192.png"), "subresource miss should populate own cache");
    console.log("sw subresource own-cache OK (network hits during test: " + networkHits + ")");
  }
  console.log("ALL SW TESTS PASSED");
})().catch(e => { console.error(e); process.exit(1); });
