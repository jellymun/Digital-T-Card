const fs = require("fs");
const vm = require("vm");
const assert = require("assert");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(ROOT, "OM_TCard.html"), "utf8");
const scripts = [...html.matchAll(/<script>\s*\n([\s\S]*?)<\/script>/g)].map(m => m[1]);
const code = scripts[scripts.length - 1];
new vm.Script(code);

const store = new Map();
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
globalThis.window = globalThis;
globalThis.crypto = require("crypto").webcrypto;
globalThis.addEventListener = () => {};
globalThis.navigator = {};
globalThis.location = { reload() {} };
const alerts = [];
globalThis.alert = m => alerts.push(String(m));
globalThis.confirm = () => true;
globalThis.prompt = () => null;
const els = {};
function el(id) {
  if (!els[id]) els[id] = {
    id, value: "", textContent: "", innerHTML: "", checked: false, dataset: {},
    style: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    querySelector: () => null,
    querySelectorAll: () => []
  };
  return els[id];
}
globalThis.document = { getElementById: el, querySelectorAll: () => [], querySelector: () => null };

const pakoCode = scripts.find(s => s.includes("pako 2.1.0"));
assert.ok(pakoCode, "bundled pako block not found in OM_TCard.html");
vm.runInThisContext(pakoCode);
assert.strictEqual(typeof globalThis.pako?.deflate, "function", "pako did not load");

vm.runInThisContext(code + `
;globalThis.__api = {
  processIncomingPayload, openScanner, getAllOpsUnits, stateReady, state: () => state
};`);
const api = globalThis.__api;
const S = () => api.state();
const packet = rel => fs.readFileSync(path.join(ROOT, "test-data", rel), "utf8").trim();

(async () => {
  await api.stateReady;

  // Starter first: adopts key, locks SEC Gold, defaults title callsign
  api.openScanner("cmd");
  api.processIncomingPayload(packet("starters/starter-gold-sector.txt"));
  assert.strictEqual(S().ops.secKey, "test-key-884");
  assert.strictEqual(S().stl.level, "SEC");
  assert.strictEqual(S().stl.sector, "Gold");
  assert.strictEqual(S().stl.callsign, "Gold Sector Leader");
  console.log("starter OK");

  // All 13 truck packets straight at Operations
  api.openScanner("ops");
  const truckFiles = fs.readdirSync(path.join(ROOT, "test-data", "trucks")).sort();
  assert.strictEqual(truckFiles.length, 13);
  for (const f of truckFiles) api.processIncomingPayload(packet(`trucks/${f}`));
  assert.strictEqual(S().ops.divisions.length, 1);
  assert.strictEqual(S().ops.divisions[0].name, "North Division");
  assert.deepStrictEqual(S().ops.divisions[0].sectors.map(x => x.name), ["Gold"]);
  assert.strictEqual(S().ops.divisions[0].sectors[0].units.length, 13);

  // Strike, sector and division packets at Ops (dedupe keeps 13 unique)
  api.processIncomingPayload(packet("strike/GOLD-ST1.txt"));
  api.processIncomingPayload(packet("sector/GOLD-SECTOR.txt"));
  api.processIncomingPayload(packet("division/NORTH-DIVISION.txt"));
  const all = api.getAllOpsUnits();
  assert.strictEqual(all.length, 13, "unique appliances at Ops: " + all.map(x => x.unit.callsign).join(","));
  assert.strictEqual(S().ops.divisions[0].sectors.length, 1, "phantom sectors created");
  console.log("ops import of all packets OK");

  // Downward: truck into Strike, strike packet into Command (alloc stamped)
  el("k_callsign").value = "GOLD ST1"; el("k_level").value = "ST";
  el("k_division").value = "North Division"; el("k_sector").value = "Gold"; el("k_comms").value = "GRN 401 / PMR 7";
  api.openScanner("strike");
  api.processIncomingPayload(packet("trucks/NORTHVALE-1A-CAT1.txt"));
  assert.strictEqual(S().strike.units.length, 1);
  assert.strictEqual(S().strike.units[0].alloc.sector, "Gold");
  api.openScanner("cmd");
  api.processIncomingPayload(packet("strike/GOLD-ST2.txt"));
  assert.strictEqual(S().stl.containers[0].callsign, "GOLD ST2");
  assert.strictEqual(S().stl.containers[0].units[0].alloc.sector, "Gold");
  console.log("strike->command flow OK");

  console.log("ALL PACKET FILES VERIFIED");
})().catch(e => { console.error("FAIL:", e); process.exit(1); });
