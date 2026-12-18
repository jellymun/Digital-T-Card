const fs = require("fs");
const vm = require("vm");
const assert = require("assert");

const html = fs.readFileSync(require("path").join(__dirname, "..", "OM_TCard.html"), "utf8");
const scripts = [...html.matchAll(/<script>\s*\n([\s\S]*?)<\/script>/g)].map(m => m[1]);
const code = scripts[scripts.length - 1];
new vm.Script(code); // syntax check
console.log("syntax OK, script chars:", code.length);

// --- browser stubs ---
const store = new Map();
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
globalThis.window = globalThis;
globalThis.crypto = require("crypto").webcrypto;
let domReady = null;
globalThis.addEventListener = (ev, fn) => { if (ev === "DOMContentLoaded") domReady = fn; };
globalThis.navigator = {};
globalThis.location = { reload() {} };
const alerts = [];
globalThis.alert = m => alerts.push(String(m));
globalThis.confirm = () => true;
globalThis.prompt = () => null;
const els = {};
function el(id) {
  if (!els[id]) {
    const classes = new Set();
    els[id] = {
      id, value: "", textContent: "", innerHTML: "", checked: false, dataset: {},
      style: {},
      classList: {
        add: c => classes.add(c),
        remove: c => classes.delete(c),
        toggle: (c, force) => { if (force === undefined ? !classes.has(c) : force) classes.add(c); else classes.delete(c); },
        contains: c => classes.has(c)
      },
      querySelector: () => null,
      querySelectorAll: () => []
    };
  }
  return els[id];
}
globalThis.document = {
  getElementById: el,
  querySelectorAll: sel => {
    const m = String(sel).match(/^#([\w-]+) \.chip\.on$/);
    return m ? (globalThis.__chips?.[m[1]] || []).map(v => ({ dataset: { val: v } })) : [];
  },
  querySelector: () => null
};

const pakoCode = scripts.find(s => s.includes("pako 2.1.0"));
assert.ok(pakoCode, "bundled pako block not found in OM_TCard.html");
vm.runInThisContext(pakoCode);
assert.strictEqual(typeof globalThis.pako?.deflate, "function", "pako did not load");

vm.runInThisContext(code + `
;globalThis.__api = {
  encodePacket, decodePacket, isValidContainer, collectActiveUnitsFromContainer,
  getAllOpsUnits, importContainerToOps, runPrivacyPurge24h, applyOpsStarterPacket,
  syncCommandStarterUI, syncSTLFromForm, renderOpsSectorRow, onCommandSectorSelect,
  sectorLeaderTitle, generateOpsAllocationQR, generateOpsDivisionStarterQR,
  ensureStateShape, syncStrikeFromForm, renderStrike, importCurrentTruckToStrike, importCurrentStrikeToCmd, clearAllData,
  imtSectionNames, syncOpsMeta, renderOpsDashboard,
  allocateMyCardToIMT, allocatePersonToIMT, unallocateIMT, renderIMT, clearMyCard,
  processIncomingPayload, openScanner, fetchCurrentWeather, renderTruckRoster,
  hasSkill, allocateManualIMT, toggleAuditHistory, moveOpsUnit, setOpsUnitField, setOpsSectorStatus,
  setOpsDivisionComms, setOpsSectorComms, emailAuditTrail, generateReport,
  normAgency, normCat, catLabel, discFor, discHtml, unitTypeCounts, updateWeightDisc, syncTruckFromForm,
  nearestHour, toggleLACES, renderLACESBtn,
  toggleMenuTab, applyTabVisibility, undoRemoveOpsSection, removeOpsDivision, removeOpsSector, switchView,
  setThemeMode, applyThemeMode, savedThemeMode,
  splitPacketFrames, parsePacketFrame, addPacketFrame,
  readPickValue, setPickValue, QUAL_OPTIONS, AGENCY_OPTIONS, CAT_OPTIONS, renderSTL, selectOpsTargetByIndex, savePerson, forceRefreshApp,
  checkForUpdate, versionGt, showUpdateBanner, dismissUpdateBanner, swMayHaveUpdate, shareHomepageQR, HOMEPAGE_URL,
  APP_VERSION, APP_WHATS_NEW, openMenuModal, closeMenuModal,
  addManualCrew, addBuiltCrew, removeBuiltCrew, buildTruckFromStrike, renderBuiltCrew, toggleSection,
  showLocationPopup, skipLocationPopup, useManualLocation, useMyLocationFromPopup, storedCoords,
  state: () => state, saveState, loadState, stateReady
};`);

const api = globalThis.__api;
const S = () => api.state();

(async () => {
  await api.stateReady;
  el("view-ops-dash").classList.add("active");

  // 9: nested emails stripped from C packets
  const pkt = api.encodePacket({ t: "C", callsign: "X1", units: [{ callsign: "T1", crew: [{ role: "OIC", person: { id: "1", name: "A Person", email: "secret@example.com" } }] }] });
  const dec = api.decodePacket(pkt);
  assert.ok(!JSON.stringify(dec).includes("secret@example.com"), "email leaked in C packet");
  assert.strictEqual(dec.units[0].crew[0].person.name, "A Person");
  console.log("9 nested email strip OK");

  // 7: malformed container rejected, valid accepted
  assert.strictEqual(api.isValidContainer({ callsign: "X", units: [{ callsign: "T1", crew: [{ role: "CREW" }] }] }), false);
  assert.strictEqual(api.isValidContainer({ callsign: "X", units: [{ callsign: "T1", crew: [{ role: "CREW", person: { id: "1", name: "N" } }] }] }), true);
  console.log("7 packet validation OK");

  // 8: dedupe direct + nested, case/space-insensitive
  const deduped = api.collectActiveUnitsFromContainer({
    units: [{ callsign: "T1", crew: [] }],
    containers: [{ callsign: "S1", units: [{ callsign: "t1 ", crew: [] }, { callsign: "T2", crew: [] }, { callsign: "T1", agency: "FRNSW", crew: [] }] }]
  });
  assert.strictEqual(deduped.length, 3);
  console.log("8 collect dedupe OK");

  // 3: SEC starter cannot unlock DIV; DIV starter locks sector list, sector == ""
  el("c_level").value = "SEC";
  el("c_sector_select").style.display = "none";
  api.applyOpsStarterPacket({ t: "A", incId: "INC1", division: "North", sector: "Sector A", divSectors: ["Sector A", "Sector B"], targetLevel: "SEC", comms: "GRN 1", secKey: "k" });
  assert.strictEqual(S().stl.level, "SEC");
  el("c_level").value = "DIV";
  api.syncCommandStarterUI();
  assert.strictEqual(el("c_level").value, "SEC", "SEC starter unlocked DIV");
  api.applyOpsStarterPacket({ t: "A", incId: "INC1", division: "North", sector: "", divSectors: ["Sector A", "Sector B"], targetLevel: "DIV", comms: "GRN 1", secKey: "k" });
  assert.strictEqual(S().stl.level, "DIV");
  el("c_level").value = "DIV";
  api.syncCommandStarterUI();
  assert.strictEqual(el("c_level").value, "DIV", "DIV starter did not unlock DIV");
  api.syncSTLFromForm();
  assert.strictEqual(S().stl.sector, "", "DIV sector should be empty (commands all)");
  assert.ok(el("c_sector").value.includes("Sector B"), "DIV should show Ops sector list");
  assert.strictEqual(el("c_sector_select").style.display, "none");
  console.log("3 starter gating OK");

  // 5: DIV import uses division field, creates no phantom sectors
  alerts.length = 0;
  S().ops.divisions = []; S().ops.directSectors = []; S().ops.sector = ""; S().ops.division = "";
  api.importContainerToOps({ t: "C", level: "DIV", callsign: "NORTH 1", division: "North Division", sector: "", comms: "GRN", units: [{ callsign: "T9", crew: [] }], containers: [] });
  assert.strictEqual(S().ops.divisions[0].name, "North Division");
  assert.strictEqual(S().ops.divisions[0].sectors.length, 0, "phantom sector created (DIV direct)");
  api.importContainerToOps({ t: "C", level: "ST", callsign: "ST1", division: "North Division", sector: "", comms: "GRN", units: [{ callsign: "T8", crew: [] }], containers: [] });
  assert.strictEqual(S().ops.divisions[0].sectors.length, 0, "phantom Unassigned sector created");
  assert.ok(alerts.some(a => a.includes("Not filed")), "expected not-filed alert");
  console.log("5 ops import naming/phantom OK");

  // 6: purge depth-3 + truck crew
  S().stl = {
    level: "DIV", callsign: "D1", comms: "", division: "", sector: "", opsStarter: null, units: [],
    containers: [{ level: "SEC", callsite: "", callsign: "S1", units: [], containers: [{ level: "ST", callsign: "ST1", units: [{ callsign: "T1", crew: [{ role: "CREW", person: { id: "9", name: "Deep Person", mobile: "0400000000", dietNote: "x", ice: "y" } }] }], containers: [] }] }]
  };
  S().truck.crew = [{ role: "CREW", person: { id: "8", name: "Truck Person", mobile: "0411111111" } }];
  S().ops.directSectors = []; S().ops.divisions = [];
  api.runPrivacyPurge24h();
  const deep = S().stl.containers[0].containers[0].units[0].crew[0].person;
  assert.strictEqual(deep.name, "[REDACTED +24H]");
  assert.strictEqual(deep.id, "WIPED");
  assert.strictEqual(S().truck.crew[0].person.name, "[REDACTED +24H]");
  console.log("6 purge recursion OK");

  // 8b: Ops totals merge STL-only units, still deduped
  S().ops.directSectors = [{ name: "S1", comms: "", units: [{ callsign: "OPS1", crew: [] }], containers: [] }];
  S().ops.divisions = [];
  S().stl = { level: "ST", callsign: "ST1", comms: "", division: "", sector: "S1", opsStarter: null, units: [{ callsign: "ONLYSTL", crew: [] }, { callsign: "ops1", crew: [] }], containers: [] };
  const all = api.getAllOpsUnits();
  assert.deepStrictEqual(all.map(x => x.unit.callsign).sort(), ["ONLYSTL", "OPS1"]);
  console.log("8b ops merge OK");

  // 10: sector row uses indexes, quoted name escaped in display
  const row = api.renderOpsSectorRow({ name: 'Sector "A"', comms: "", units: [], containers: [] }, -1, 0, "");
  assert.ok(row.includes("selectOpsTargetByIndex(-1, 0)"), "index handler missing");
  assert.ok(!row.includes("JSON.stringify"), "name interpolation remains");
  assert.ok(row.includes("&quot;"), "display name not escaped");
  console.log("10 onclick by index OK");

  // Sector leader title: derivation + passed in Section QR + receiver default
  assert.strictEqual(api.sectorLeaderTitle("Gold"), "Gold Sector Leader");
  assert.strictEqual(api.sectorLeaderTitle("Gold Sector"), "Gold Sector Leader");
  assert.strictEqual(api.sectorLeaderTitle("Gold Sector Leader"), "Gold Sector Leader");
  assert.strictEqual(api.sectorLeaderTitle("  "), "");
  el("ops_inc_id").value = "INC9"; el("ops_div").value = "North"; el("ops_sec").value = "Gold";
  el("ops_comms").value = "GRN 9"; el("ops_key").value = "k9";
  api.generateOpsAllocationQR();
  const secPacket = api.decodePacket(el("wireText").value);
  assert.strictEqual(secPacket.sector, "Gold");
  assert.strictEqual(secPacket.leaderTitle, "Gold Sector Leader");
  assert.strictEqual(secPacket.targetLevel, "SEC");
  S().ops.divisions = [{ name: "North", comms: "GRN 9", sectors: [{ name: "Gold", comms: "", units: [], containers: [] }, { name: "Silver Sector", comms: "", units: [], containers: [] }] }];
  S().ops.directSectors = [];
  api.generateOpsDivisionStarterQR(0);
  const divPacket = api.decodePacket(el("wireText").value);
  assert.deepStrictEqual(divPacket.divLeaderTitles, ["Gold Sector Leader", "Silver Sector Leader"]);
  S().stl.callsign = ""; S().stl.level = "ST";
  el("c_callsign").value = "";
  api.applyOpsStarterPacket(secPacket);
  assert.strictEqual(S().stl.opsStarter.leaderTitle, "Gold Sector Leader");
  assert.strictEqual(S().stl.callsign, "Gold Sector Leader");
  assert.strictEqual(S().stl.sector, "Gold");
  assert.ok(api.renderOpsSectorRow({ name: "Gold", comms: "", units: [], containers: [] }, 0, 0, "North").includes("Gold Sector Leader"));
  console.log("sector leader title OK");

  // Encryption at rest: save, raw blob has no plaintext, reload restores
  S().person.name = "Secret Person";
  await api.saveState();
  const raw = store.get("rfs_tcard_state_v2");
  assert.ok(raw && raw.startsWith("E1:"), "state not encrypted: " + String(raw).slice(0, 40));
  assert.ok(!raw.includes("Secret Person"), "plaintext name in stored blob");
  S().person.name = "Changed";
  await api.loadState();
  assert.strictEqual(S().person.name, "Secret Person", "decrypt reload failed");
  console.log("encryption roundtrip OK");

  // 2: starter stamps existing attached truck (downward) without touching task text fields other than alloc/stId
  S().stl = { level: "ST", callsign: "ST9", comms: "OLD", division: "OldDiv", sector: "OldSec", opsStarter: null, units: [{ callsign: "T1", crew: [], alloc: { division: "OldDiv", sector: "OldSec", comms: "OLD" } }], containers: [] };
  S().truck.task = "STAGING AREA";
  el("c_callsign").value = "ST9";
  api.applyOpsStarterPacket({ t: "A", incId: "INC2", division: "NewDiv", sector: "NewSec", targetLevel: "SEC", comms: "NEWCOMMS", secKey: "k2" });
  assert.strictEqual(S().truck.alloc.division, "NewDiv");
  assert.strictEqual(S().truck.task, "STAGING AREA", "task/location overwritten by starter");
  assert.strictEqual(S().stl.units[0].alloc.division, "NewDiv", "existing attached unit not re-stamped");
  console.log("2 downward stamp OK");

  // Split entities: legacy migration, strike != command, pull flows, clear all
  S().stl = { level: "ST", callsign: "LEGACY ST", comms: "", division: "D", sector: "S", opsStarter: null, units: [{ callsign: "LT1", crew: [] }], containers: [] };
  S().strike = { level: "ST", callsign: "", comms: "", division: "", sector: "", units: [], containers: [] };
  api.ensureStateShape();
  assert.strictEqual(S().strike.callsign, "LEGACY ST");
  assert.strictEqual(S().stl.level, "SEC");
  S().strike = { level: "ST", callsign: "GOLD ST1", comms: "", division: "North", sector: "Gold", units: [], containers: [] };
  el("k_callsign").value = "GOLD ST1"; el("k_level").value = "ST"; el("k_division").value = "North"; el("k_sector").value = "Gold"; el("k_comms").value = "GRN 1";
  el("c_callsign").value = "CUSTOM CMD";
  api.applyOpsStarterPacket({ t: "A", incId: "INC1", division: "North", sector: "Gold", leaderTitle: "Gold Sector Leader", targetLevel: "SEC", comms: "GRN 1", secKey: "k" });
  assert.strictEqual(S().strike.callsign, "GOLD ST1", "sector starter renamed strike team");
  assert.strictEqual(S().stl.callsign, "CUSTOM CMD");
  api.syncStrikeFromForm();
  assert.strictEqual(S().strike.callsign, "GOLD ST1");
  S().truck.callsign = ""; S().truck.crew = [];
  el("t_callsign").value = "TRUCK 1";
  S().strike.units = []; S().strike.containers = [];
  api.importCurrentTruckToStrike();
  assert.strictEqual(S().strike.units[0].callsign, "TRUCK 1");
  assert.strictEqual(S().strike.units[0].alloc.sector, "Gold");
  assert.strictEqual(S().strike.units[0].stId, "GOLD ST1");
  api.renderStrike();
  assert.strictEqual(String(el("k_trucks").textContent), "1");
  el("c_callsign").value = "GOLD CMD 1"; el("c_level").value = "SEC";
  api.importCurrentStrikeToCmd();
  assert.strictEqual(S().stl.containers[0].callsign, "GOLD ST1");
  assert.strictEqual(S().stl.containers[0].units[0].alloc.sector, "Gold");
  S().person.name = "ToClear"; S().person.id = "777001"; S().ops.incId = "TOINC";
  api.saveState();
  await api.clearAllData();
  assert.strictEqual(S().person.name, "ToClear", "clear-all should keep My Card");
  assert.strictEqual(S().ops.incId, "", "clear-all should wipe Operations");
  await api.clearMyCard();
  assert.strictEqual(S().person.name, "");
  assert.strictEqual(S().person.id, "");
  console.log("split entities + clear all OK");

  // 3b: SEC sector pick from Ops list sticks across re-render
  api.applyOpsStarterPacket({ t: "A", incId: "INC1", division: "North", sector: "", divSectors: ["Sector A", "Sector B"], targetLevel: "DIV", comms: "GRN 1", secKey: "k" });
  el("c_level").value = "SEC";
  el("c_sector_select").style.display = "block";
  el("c_sector_select").value = "Sector B";
  api.onCommandSectorSelect();
  assert.strictEqual(S().stl.sector, "Sector B");
  assert.strictEqual(el("c_sector_select").value, "Sector B");
  console.log("3b sector select sticks OK");

  // AIIMS level: incident name + L2/L3 auto sections, generation rules
  el("ops_inc_name").value = "Test Complex"; el("ops_level").value = "L3";
  el("ops_inc_id").value = "INC-L3"; el("ops_div").value = "North"; el("ops_sec").value = "Gold";
  el("ops_comms").value = "GRN 9"; el("ops_key").value = "k9";
  api.syncOpsMeta();
  assert.strictEqual(S().ops.incName, "Test Complex");
  assert.strictEqual(S().ops.level, "L3");
  assert.deepStrictEqual(api.imtSectionNames(), ["Planning", "Operations", "Logistics"]);
  S().ops.level = "L2";
  assert.deepStrictEqual(api.imtSectionNames(), ["Planning", "Operations", "Logistics"]);
  api.renderOpsDashboard();
  assert.ok(el("aiims_tree").innerHTML.includes("Planning"));
  assert.ok(el("aiims_tree").innerHTML.includes("Logistics"));
  assert.ok(el("aiims_tree").innerHTML.includes("Test Complex"));
  assert.ok(el("aiims_tree").innerHTML.includes("AIIMS Level 2"));
  el("ops_level").value = "L2";
  api.generateOpsAllocationQR();
  const lvlPacket = api.decodePacket(el("wireText").value);
  assert.strictEqual(lvlPacket.division, "");
  assert.strictEqual(lvlPacket.sector, "Gold");
  assert.strictEqual(lvlPacket.level, "L2");
  assert.strictEqual(lvlPacket.incName, "Test Complex");
  assert.strictEqual(lvlPacket.leaderTitle, "Gold Sector Leader");
  alerts.length = 0;
  const wireBefore = el("wireText").value;
  api.generateOpsDivisionStarterQR(0);
  assert.ok(alerts.some(a => a.includes("Level 2")), "DIV starter not blocked at L2");
  assert.strictEqual(el("wireText").value, wireBefore);
  el("ops_level").value = "L3"; el("ops_div").value = "";
  alerts.length = 0;
  api.generateOpsAllocationQR();
  assert.ok(alerts.some(a => a.includes("Level 3: pick a division")), "L3 sector without division not blocked");
  console.log("AIIMS level OK");

  // IMT allocation cards + audit trail (allocated -> replaced -> unallocated, scan-to-slot)
  el("p_id").value = "111"; el("p_name").value = "Test IC Person"; el("p_mobile").value = "0400111222";
  api.allocateMyCardToIMT("ic");
  assert.strictEqual(S().ops.imt.ic.person.name, "Test IC Person");
  assert.strictEqual(S().ops.audit[0].action, "allocated");
  assert.strictEqual(S().ops.audit[0].toPerson.id, "111");
  assert.ok(S().ops.audit[0].at);
  api.allocatePersonToIMT("ic", { id: "222", name: "Replacement Person", mobile: "0400333444" });
  assert.strictEqual(S().ops.imt.ic.person.name, "Replacement Person");
  assert.strictEqual(S().ops.audit[0].action, "replaced");
  assert.strictEqual(S().ops.audit[0].fromPerson.id, "111");
  assert.strictEqual(S().ops.audit[0].toPerson.id, "222");
  const auditLen = S().ops.audit.length;
  assert.strictEqual(api.allocatePersonToIMT("ic", { id: "222", name: "Replacement Person" }), "same");
  assert.strictEqual(S().ops.audit.length, auditLen);
  api.unallocateIMT("ic");
  assert.strictEqual(S().ops.imt.ic, null);
  assert.strictEqual(S().ops.audit[0].action, "unallocated");
  assert.strictEqual(S().ops.audit[0].toPerson, null);
  api.allocatePersonToIMT("plan", { id: "333", name: "Plan Person", mobile: "0400555666" });
  api.openScanner("imt:log");
  api.processIncomingPayload(api.encodePacket({ t: "P", id: "444", name: "Log Person", brigade: "Testvale", mobile: "0400777888" }));
  assert.strictEqual(S().ops.imt.log.person.name, "Log Person");
  api.renderOpsDashboard();
  assert.ok(el("aiims_tree").innerHTML.includes("Plan Person"));
  assert.ok(el("aiims_tree").innerHTML.includes("Log Person"));
  api.renderIMT();
  assert.ok(el("imt_cards").innerHTML.includes("Plan Person"));
  assert.ok(el("audit_list").innerHTML.includes("Replacement Person"));
  assert.ok(el("audit_list").innerHTML.includes("replaced"));
  console.log("IMT allocation + audit OK");

  // Weather: Open-Meteo-shaped response renders current + heat stress; offline shows unavailable
  S().truck.loc = { grid: "", w3w: "", lat: -33.86, lon: 151.21 };
  globalThis.fetch = async url => {
    assert.ok(String(url).includes("api.open-meteo.com"));
    assert.ok(String(url).includes("-33.8600"));
    return { ok: true, json: async () => ({
      current: { time: "2026-12-15T14:00", temperature_2m: 36, relative_humidity_2m: 25, apparent_temperature: 39, weather_code: 0, wind_speed_10m: 30, wind_direction_10m: 315, wind_gusts_10m: 55 },
      hourly: {
        time: ["2026-12-15T09:00", "2026-12-15T10:00", "2026-12-15T15:00"],
        temperature_2m: [27, 29, 37], relative_humidity_2m: [40, 34, 20], apparent_temperature: [29, 31, 40],
        weather_code: [1, 1, 0], wind_speed_10m: [15, 22, 45], wind_direction_10m: [315, 320, 330], wind_gusts_10m: [25, 35, 70]
      }
    }) };
  };
  await api.fetchCurrentWeather();
  assert.ok(el("wx_current").textContent.includes("36"));
  assert.ok(el("wx_current").textContent.includes("NW"));
  assert.ok(el("wx_heat").innerHTML.includes("EXTREME"));
  assert.ok(el("wx_1000").innerHTML.includes("29"));
  assert.ok(el("wx_1000").innerHTML.includes("MODERATE"));
  assert.ok(el("wx_1500").innerHTML.includes("37"));
  assert.ok(el("wx_1500").innerHTML.includes("EXTREME"));
  globalThis.fetch = async () => { throw new Error("offline"); };
  await api.fetchCurrentWeather();
  assert.ok(el("wx_current").textContent.includes("unavailable"));
  assert.ok(el("wx_1000").innerHTML.includes("Unavailable"));

  // Location popup: shown with no coords, skip sticks, manual entry stores coords
  S().truck.loc = { grid: "", w3w: "", lat: null, lon: null };
  S().weatherSkipped = false;
  assert.strictEqual(api.storedCoords(), null);
  api.showLocationPopup();
  assert.ok(el("locModal").classList.contains("open"));
  api.skipLocationPopup();
  assert.strictEqual(S().weatherSkipped, true);
  assert.ok(!el("locModal").classList.contains("open"));
  // Deferred location: first weather use with no coords re-opens the popup (no fetch)
  await api.fetchCurrentWeather();
  assert.ok(el("locModal").classList.contains("open"), "weather with no coords must defer to the location popup");
  assert.ok(el("wx_current").textContent.includes("unavailable"));
  api.skipLocationPopup();
  el("loc_lat").value = "-33.8600"; el("loc_lon").value = "151.2100";
  api.useManualLocation();
  assert.strictEqual(S().truck.loc.lat, -33.86);
  assert.strictEqual(S().truck.loc.lon, 151.21);
  assert.ok(!el("locModal").classList.contains("open"));
  console.log("weather OK");

  // Nearest-hour DTG default, Situational Awareness panel, LACES toggle, PAR removed
  assert.strictEqual(api.nearestHour(new Date(2026, 11, 18, 14, 48, 30)).getHours(), 15, "14:48 rounds up to 15:00");
  assert.strictEqual(api.nearestHour(new Date(2026, 11, 18, 14, 48, 30)).getMinutes(), 0);
  assert.strictEqual(api.nearestHour(new Date(2026, 11, 18, 14, 12)).getHours(), 14, "14:12 rounds down to 14:00");
  assert.strictEqual(api.nearestHour(new Date(2026, 11, 18, 23, 48)).getDate(), 19, "23:48 rolls to next day 00:00");
  assert.ok(html.includes("Situational Awareness") && !html.includes("Fireground Weather & Heat Stress"), "weather panel renamed to Situational Awareness");
  assert.ok(!html.includes("PAR Roll Call") && !html.includes("openParModal"), "PAR roll call removed");
  S().truck.checks.LACES = false;
  api.toggleLACES();
  assert.strictEqual(S().truck.checks.LACES, true, "LACES toggle flips truck check");
  assert.ok(el("lacesToggle").textContent.includes("Briefed"), "LACES button reflects briefed state");
  assert.ok(html.includes("IMSAFER self-check") && html.includes("Crew Briefing"), "FP2 IMSAFER notes + Crew Briefing label present");
  console.log("nearest-hour + LACES + PAR removal OK");

  // Roster XSS: hostile scanned name/spec render as escaped text, not markup
  S().truck.crew = [{ role: "CREW", person: { id: "666", name: "<img src=x onerror=alert(1)>", qual: 1, ba: 0, saw: 0, spec: ["<svg onload=alert(2)>"] } }];
  api.renderTruckRoster();
  assert.ok(el("t_roster_list").innerHTML.includes("&lt;img"), "crew name not escaped");
  assert.ok(!el("t_roster_list").innerHTML.includes("<img src=x onerror"), "crew name injected markup");
  assert.ok(!el("t_roster_list").innerHTML.includes("<svg onload"), "spec injected markup");
  S().truck.crew = [];
  console.log("roster XSS escaped OK");

  // Legacy packet prefix still imports; new packets use FC1
  const fcPacket = api.encodePacket({ t: "P", id: "555", name: "Legacy Person" });
  assert.ok(fcPacket.startsWith("FC1:"));
  const legacyPacket = fcPacket.replace("FC1:", "RFS1:");
  assert.strictEqual(api.decodePacket(legacyPacket).name, "Legacy Person");
  const tPacket = api.encodePacket({ t: "T", callsign: "TAMPER 1", crew: [] });
  const badPacket = tPacket.slice(0, -1) + (tPacket.endsWith("0") ? "1" : "0");
  assert.throws(() => api.decodePacket(badPacket), /signature mismatch/);
  console.log("legacy prefix OK");

  // About section shows version + what's new from the single constants
  assert.ok(/^\d+\.\d+\.\d+(-dev)?$/.test(api.APP_VERSION), "APP_VERSION must be semver");
  const versionJson = JSON.parse(fs.readFileSync(require("path").join(__dirname, "..", "version.json"), "utf8"));
  assert.strictEqual(versionJson.version, api.APP_VERSION, "version.json must match APP_VERSION");
  const changelogText = fs.readFileSync(require("path").join(__dirname, "..", "CHANGELOG.md"), "utf8");
  assert.ok(changelogText.includes(`## [Unreleased] — ${api.APP_VERSION}`), "changelog Unreleased heading must carry current APP_VERSION");
  for (const m of changelogText.matchAll(/^## \[\d+\.\d+\.\d+\] - (.+)$/gm)) {
    assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(m[1].trim()), `non-ISO changelog date: ${m[1]}`);
  }
  api.openMenuModal();
  assert.ok(el("menuModal").classList.contains("open"));
  assert.ok(el("about_version").textContent.includes(api.APP_VERSION));
  assert.ok(html.includes('href="CHANGELOG.md"'), "menu should link to CHANGELOG.md instead of inline whats-new");
  assert.ok(!html.includes('id="about_whatsnew"'), "inline whats-new block should be gone");
  assert.ok(html.includes("max-height: calc(100dvh"), "menu box should be viewport-capped");
  api.closeMenuModal();
  assert.ok(!el("menuModal").classList.contains("open"));
  console.log("about/version OK");

  // Toggle buttons show/hide the manual sections
  el("manualCrewForm").style.display = "none";
  api.toggleSection("manualCrewForm");
  assert.strictEqual(el("manualCrewForm").style.display, "block");
  api.toggleSection("manualCrewForm");
  assert.strictEqual(el("manualCrewForm").style.display, "none");
  el("buildTruckPanel").style.display = "none";
  api.toggleSection("buildTruckPanel");
  assert.strictEqual(el("buildTruckPanel").style.display, "block");

  // Manual crew (no phone) on Truck + built truck from Strike (direct add + FC1 code)
  globalThis.__chips = { m_spec_chips: ["BAO"], b_spec_chips: ["SFF", "TFI"] };
  el("m_name").value = "Walkup Person"; el("m_id").value = "880001"; el("m_brigade").value = "Testvale";
  el("m_agency").value = "NPWS"; el("m_qual").value = "2"; el("m_role").value = "CREW";
  el("m_ba").value = "2"; el("m_saw").value = "1"; el("m_diet").value = "0"; el("m_mobile").value = "";
  S().truck.crew = [];
  api.addManualCrew();
  assert.strictEqual(S().truck.crew.length, 1);
  assert.strictEqual(S().truck.crew[0].person.name, "Walkup Person");
  assert.strictEqual(S().truck.crew[0].person.ba, 2);
  el("k_callsign").value = "GOLD ST1"; el("k_level").value = "ST";
  el("k_division").value = "North Division"; el("k_sector").value = "Gold"; el("k_comms").value = "GRN 401";
  el("b_name").value = "Built Person"; el("b_id").value = "880002"; el("b_brigade").value = "Testvale";
  el("b_agency").value = "NPWS"; el("b_qual").value = "4"; el("b_ba").value = "0"; el("b_saw").value = "3";
  el("b_role").value = "OIC"; el("b_mobile").value = "";
  api.addBuiltCrew();
  assert.ok(el("built_crew_list").innerHTML.includes("Built Person"));
  el("bt_callsign").value = "BUILT 1A"; el("bt_cat").value = "CAT1"; el("bt_weight").value = "H";
  el("bt_roof").value = "7999"; el("bt_caba").value = "4"; el("bt_agency").value = "NPWS";
  el("bt_status").value = "AVL"; el("bt_task").value = "TEST STAGING"; el("bt_hrs").value = "12";
  const unitsBefore = S().strike.units.length;
  api.buildTruckFromStrike();
  assert.strictEqual(S().strike.units.length, unitsBefore + 1);
  const builtTruck = S().strike.units[S().strike.units.length - 1];
  assert.strictEqual(builtTruck.callsign, "BUILT 1A");
  assert.strictEqual(builtTruck.crew[0].person.name, "Built Person");
  assert.strictEqual(builtTruck.alloc.sector, "Gold");
  assert.ok(el("wireText").value.startsWith("FC1:"));
  assert.strictEqual(api.decodePacket(el("wireText").value).callsign, "BUILT 1A");
  assert.ok(el("built_crew_list").innerHTML.includes("No crew added"));
  console.log("manual crew + built truck OK");

  // Todo items: legacy skills read-compat, manual IMT, audit toggle, Ops status/move
  const legacySkills = api.decodePacket(api.encodePacket({ t: "P", id: "990", name: "Legacy Skills", ba: 2, saw: 3, lic: ["RFD"], spec: ["SFA"] }));
  assert.ok(api.hasSkill(legacySkills, "BAO") && api.hasSkill(legacySkills, "TFF") && api.hasSkill(legacySkills, "FAA") && api.hasSkill(legacySkills, "RFD"));
  el("imt_section").value = "log"; el("imt_name").value = "Manual Log"; el("imt_id").value = "777001";
  api.allocateManualIMT();
  assert.strictEqual(S().ops.imt.log.person.name, "Manual Log");
  for (let i = 0; i < 25; i++) api.allocatePersonToIMT("plan", { id: "30" + String(i).padStart(3, "0"), name: "Filler " + i });
  api.renderIMT();
  assert.ok(el("audit_list").innerHTML.includes("older entries not shown"));
  api.toggleAuditHistory();
  assert.ok(el("auditToggleBtn").textContent.includes("latest 20"));
  assert.ok(!el("audit_list").innerHTML.includes("older entries not shown"));
  api.toggleAuditHistory();
  S().ops.directSectors = [{ name: "Staging", status: "", comms: "", units: [], containers: [] }];
  S().ops.divisions = [{ name: "North Division", comms: "", sectors: [{ name: "Gold", status: "", comms: "", units: [{ callsign: "MOVE 1A", agency: "FIRE", cat: "CAT1", status: "TSK", req: "", crew: [] }], containers: [] }] }];
  api.setOpsSectorStatus(-1, 0, "ALC");
  assert.strictEqual(S().ops.directSectors[0].status, "ALC");
  api.setOpsUnitField({ dataset: { callsign: "MOVE 1A", agency: "FIRE", field: "req" }, value: "SB" });
  assert.strictEqual(S().ops.divisions[0].sectors[0].units[0].req, "SB");
  api.renderOpsDashboard();
  assert.ok(el("aiims_tree").innerHTML.includes("Move to"));
  api.moveOpsUnit({ value: "1", dataset: { callsign: "MOVE 1A", agency: "FIRE" } });
  assert.strictEqual(S().ops.divisions[0].sectors[0].units.length, 0);
  assert.strictEqual(S().ops.directSectors[0].units[0].callsign, "MOVE 1A");
  assert.strictEqual(S().ops.directSectors[0].units[0].alloc.sector, "Staging");
  console.log("todo items OK");

  // Ops comms plans + logistics breakdown + dashboard audit/email
  S().ops.divisions = [{ name: "North Division", comms: "DIVCOMMS 1", sectors: [{ name: "Gold", status: "", comms: "SECCOMMS 9", units: [{ callsign: "LOGI 1A", agency: "RFS", cat: "CAT1", status: "AVL", crew: [{ role: "OIC", person: { id: "1", name: "Logi Person", diet: 3, dietNote: "GF" } }] }], containers: [] }] }];
  S().ops.directSectors = [];
  api.setOpsDivisionComms(0, "DIVCOMMS 2");
  assert.strictEqual(S().ops.divisions[0].comms, "DIVCOMMS 2");
  api.setOpsSectorComms(0, 0, "SECCOMMS 9");
  assert.strictEqual(S().ops.divisions[0].sectors[0].comms, "SECCOMMS 9");
  el("ops_div").value = "North Division"; el("ops_sec").value = "Gold"; el("ops_level").value = "";
  el("ops_inc_id").value = "INC9"; el("ops_comms").value = "GRN 9"; el("ops_key").value = "k9"; el("ops_inc_name").value = "Test Complex";
  api.generateOpsAllocationQR();
  assert.strictEqual(api.decodePacket(el("wireText").value).comms, "SECCOMMS 9");
  api.generateReport("LOGISTICS");
  assert.ok(el("report_output").textContent.includes("TOTAL PERSONNEL"));
  assert.ok(el("report_output").textContent.includes("Logi Person"));
  assert.ok(el("report_output").textContent.includes("North Division"));
  api.renderOpsDashboard();
  assert.ok(el("dash_audit_list").innerHTML.includes("Manual Log"));
  api.emailAuditTrail();
  assert.ok(String(globalThis.location.href).startsWith("mailto:"));
  assert.ok(String(globalThis.location.href).includes("Manual%20Log"));
  console.log("ops comms/logistics/audit OK");

  // Agency/cat free text: normalization, disc derivation, dashboard glance
  assert.strictEqual(api.normAgency("  NSW   Police "), "NSW Police");
  assert.strictEqual(api.normCat("cat 1"), "CAT1");
  assert.strictEqual(api.normCat("  Ambulance "), "Ambulance");
  assert.strictEqual(api.catLabel("CAT13"), "Bulk Water");
  assert.strictEqual(api.catLabel("CAT12"), "CAT 12 Pers. Carrier");
  assert.strictEqual(api.discFor("CAT7").t, "L");
  assert.strictEqual(api.discFor("CAT1").w, "H");
  assert.strictEqual(api.discFor("CAT11").t, "11");
  assert.strictEqual(api.discFor("OTHER", "M").t, "M");
  assert.strictEqual(api.discFor("HELI").t, "HELI");
  assert.ok(api.discHtml({ cat: "BULK", crew: [] }).includes("BW"));
  el("t_cat").value = "CAT9";
  api.updateWeightDisc();
  assert.strictEqual(el("t_weight_badge").textContent, "MU");
  el("t_cat").value = "cat 11"; el("t_status").value = "AVL";
  api.syncTruckFromForm();
  assert.strictEqual(S().truck.cat, "CAT11");
  S().ops.divisions = [{ name: "North Division", comms: "", sectors: [{ name: "Gold", status: "", comms: "", units: [
    { callsign: "GLANCE 1A", agency: "RFS", cat: "CAT1", status: "ALC", crew: [{ role: "OIC", person: { id: "1", name: "A" } }, { role: "CREW", person: { id: "2", name: "B" } }] },
    { callsign: "GLANCE 2A", agency: "NSW Police", cat: "BULK", status: "AVL", crew: [{ role: "OIC", person: { id: "3", name: "C" } }] }
  ], containers: [] }] }];
  S().ops.directSectors = [];
  api.renderOpsDashboard();
  assert.ok(el("aiims_tree").innerHTML.includes("2 Unit(s) • 3 Pax"), "sector Pax total missing");
  assert.ok(el("aiims_tree").innerHTML.includes("Types: Bulk Water ×1 · CAT 1 ×1"), "sector type counts missing");
  assert.ok(el("aiims_tree").innerHTML.includes("GLANCE 1A") && el("aiims_tree").innerHTML.includes("(CAT 1)"), "unit friendly type missing");
  console.log("agency/cat/disc/dashboard glance OK");

  // Menu tab toggles: off by default, persist, disabling the active tab bounces to My Card
  S().ui = { showCommand: false, showOps: false };
  api.applyTabVisibility();
  assert.strictEqual(el("navCommand").style.display, "none");
  assert.strictEqual(el("navOps").style.display, "none");
  api.toggleMenuTab("showCommand", true);
  assert.strictEqual(S().ui.showCommand, true);
  assert.notStrictEqual(el("navCommand").style.display, "none");
  api.toggleMenuTab("showOps", true);
  assert.notStrictEqual(el("navOps").style.display, "none");
  api.openMenuModal();
  assert.strictEqual(el("setShowCommand").checked, true);
  assert.strictEqual(el("setShowOps").checked, true);
  api.closeMenuModal();
  el("view-ops").classList.add("active");
  api.toggleMenuTab("showOps", false);
  assert.strictEqual(el("navOps").style.display, "none");
  assert.ok(el("view-person").classList.contains("active"), "disabling active Ops tab should bounce to My Card");

  // Theme: explicit light/dark persists + toggles class; auto (default) follows
  // the phone setting, staying dark when no light preference is reported.
  const themeClasses = new Set();
  globalThis.document.documentElement = { classList: { toggle: (c, v) => { v ? themeClasses.add(c) : themeClasses.delete(c); } } };
  api.setThemeMode("light");
  assert.strictEqual(localStorage.getItem("firecard_theme"), "light");
  assert.ok(themeClasses.has("theme-light"), "light mode should add theme-light");
  assert.strictEqual(api.savedThemeMode(), "light");
  api.setThemeMode("dark");
  assert.ok(!themeClasses.has("theme-light"), "dark mode should remove theme-light");
  api.setThemeMode("auto");
  assert.strictEqual(localStorage.getItem("firecard_theme"), null);
  assert.ok(!themeClasses.has("theme-light"), "auto without a light preference should stay dark (default)");
  assert.ok(html.includes('id="themeSelect"') && html.includes("prefers-color-scheme: light"), "theme UI / system detection missing");
  console.log("theme mode OK");
  api.toggleMenuTab("showCommand", false);

  // Undo delete: sector then division restore with contents intact
  S().ops.divisions = [{ name: "DelDiv", comms: "", sectors: [{ name: "DelSec", comms: "", units: [{ callsign: "UNDO 1A", crew: [{ role: "CREW", person: { id: "1", name: "U" } }] }], containers: [] }] }];
  S().ops.directSectors = [{ name: "KeepSec", comms: "", units: [], containers: [] }];
  api.removeOpsSector(-1, 0);
  assert.strictEqual(S().ops.directSectors.length, 0);
  assert.notStrictEqual(el("undoDeleteBtn").style.display, "none", "undo button should show");
  api.undoRemoveOpsSection();
  assert.strictEqual(S().ops.directSectors[0].name, "KeepSec");
  assert.strictEqual(el("undoDeleteBtn").style.display, "none");
  api.removeOpsDivision(0);
  assert.strictEqual(S().ops.divisions.length, 0);
  api.undoRemoveOpsSection();
  assert.strictEqual(S().ops.divisions[0].name, "DelDiv");
  assert.strictEqual(S().ops.divisions[0].sectors[0].units[0].callsign, "UNDO 1A");
  console.log("menu toggles + undo delete OK");

  // Multi-frame QR: sector-sized packet slices, feeds out of order + duplicate, reassembles exactly
  const bigPacket = "FC1:" + "AbC+/=xYz09".repeat(1900) + ":SIG4";
  const frames = api.splitPacketFrames(bigPacket);
  assert.strictEqual(frames.length, Math.ceil(bigPacket.length / 800));
  assert.ok(frames.every(f => f.startsWith("FC1M|") && f.length < 900), "frame shape/size wrong");
  let mfResult = null;
  [...frames].reverse().forEach(f => { mfResult = api.addPacketFrame(f); });
  api.addPacketFrame(frames[0]); // duplicate after complete starts fresh state, harmless
  assert.ok(mfResult.done, "frames never completed");
  assert.strictEqual(mfResult.payload, bigPacket);
  assert.strictEqual(api.parsePacketFrame("FC1:abc:def"), null);
  assert.strictEqual(api.parsePacketFrame("FC1M|only-one-field"), null);
  const singleFrames = api.splitPacketFrames("FC1:abc:def");
  const singleResult = api.addPacketFrame(singleFrames[0]);
  assert.ok(singleResult.done && singleResult.payload === "FC1:abc:def");
  const realTruck = api.encodePacket({ t: "T", callsign: "BIGQR 1A", crew: Array.from({ length: 6 }, (_, i) => ({ role: i ? "CREW" : "OIC", person: { id: "9000" + i, name: "Frame Person " + i, brigade: "Testvale", agency: "RFS", qual: 3, lic: [], ba: 0, saw: 0, spec: ["RAFT"], diet: 0, dietNote: "", mobile: "040000000" + i } })) });
  let realResult = null;
  api.splitPacketFrames(realTruck).forEach(f => { realResult = api.addPacketFrame(f); });
  assert.ok(realResult.done);
  assert.strictEqual(api.decodePacket(realResult.payload).callsign, "BIGQR 1A");
  console.log("multi-frame QR OK (" + frames.length + " frames for " + bigPacket.length + " chars)");

  // Paste path: a lone frame reports progress, completing frames import
  el("pasteInput").value = frames[0];
  alerts.length = 0;
  api.processIncomingPayload(frames[0]);
  assert.ok(alerts.some(a => a.includes("Multi-frame QR: received 1/")), "paste frame progress missing");
  for (const f of frames.slice(1, -1)) api.processIncomingPayload(f);
  alerts.length = 0;
  api.processIncomingPayload(frames[frames.length - 1]);
  assert.ok(alerts.some(a => a.includes("signature") || a.includes("Malformed") || a.includes("packet")), "completed frame packet should reach import path");

  // Compression: people stay FC1 (old-install compat), large trucks go FC2 and shrink under one QR
  const personPkt = api.encodePacket({ t: "P", id: "31337", name: "Small Person" });
  assert.ok(personPkt.startsWith("FC1:"), "person packet should stay FC1: " + personPkt.slice(0, 20));
  const bigTruckPkt = api.encodePacket({ t: "T", callsign: "COMP 1A", crew: Array.from({ length: 6 }, (_, i) => ({ role: i ? "CREW" : "OIC", person: { id: "8000" + i, name: "Compression Person " + i, brigade: "Testvale", agency: "RFS", qual: 3, lic: [], ba: 0, saw: 0, spec: ["RAFT"], diet: 0, dietNote: "", mobile: "040000001" + i } })) });
  assert.ok(bigTruckPkt.startsWith("FC2:"), "large truck packet should be FC2: " + bigTruckPkt.slice(0, 20));
  assert.ok(bigTruckPkt.length < 1800, "compressed truck should fit one QR, got " + bigTruckPkt.length);
  assert.strictEqual(api.decodePacket(bigTruckPkt).callsign, "COMP 1A");
  console.log("compression FC1/FC2 OK (truck packet " + bigTruckPkt.length + " chars)");

  // 1: boot hydrates My Card (and truck) from saved state, not page defaults
  S().person.id = "999001";
  S().person.name = "Hydrate Tester";
  S().truck.callsign = "HYDRATE 1";
  await domReady();
  assert.strictEqual(el("p_id").value, "999001");
  assert.strictEqual(el("p_name").value, "Hydrate Tester");
  assert.strictEqual(el("t_callsign").value, "HYDRATE 1");
  console.log("1 hydration OK");
  // Specialist summary line is wired to the chips container (id must match syncChipSummary lookup)
  assert.strictEqual(el("p_spec_chips_summary").textContent, "None selected — tap skills to add them.");
  assert.ok(html.includes('id="p_spec_chips_summary"'), "summary element id must match syncChipSummary(containerId + '_summary')");
  assert.ok(html.includes('class="chip-group skill-group" id="p_spec_chips"'), "specialist chips should use the skill grid");
  assert.ok(html.includes('<button type="button" class="chip"'), "chips must render as real toggle buttons");
  assert.ok(html.includes(".grid-2, .grid-3 { grid-template-columns: 1fr; }"), "phone breakpoint must stack grid-2 (full-width fields) as well as grid-3");

  // Bugfix round: pick-or-type dropdowns, qual default/label, Chainsaw label,
  // Command lists strike-team trucks, lenient Ops import + Staging, Select feedback
  assert.strictEqual(api.QUAL_OPTIONS[0][1], "0 - Other");
  assert.strictEqual(String(el("m_qual").value), "1", "manual qual default should be FF");
  assert.ok(!html.includes(">Sawyers<"), "Sawyers label remains");
  assert.ok(!html.includes("downloadAppFile"), "Download-app-to-phone should be removed");
  assert.ok(html.includes(">Chainsaw</div>"));
  el("p_id").value = "424242"; el("p_name").value = "Pick Tester";
  el("p_agency").value = "__other__"; el("p_agency_other").value = "  NSW   Police ";
  api.savePerson(true);
  assert.strictEqual(S().person.agency, "NSW Police");
  api.setPickValue("t_cat", "Ambulance", api.CAT_OPTIONS, "CAT1");
  assert.strictEqual(el("t_cat").value, "__other__");
  assert.strictEqual(el("t_cat_other").value, "Ambulance");
  el("t_status").value = "AVL";
  api.syncTruckFromForm();
  assert.strictEqual(S().truck.cat, "Ambulance");
  api.setPickValue("t_cat", "CAT9", api.CAT_OPTIONS, "CAT1");
  assert.strictEqual(el("t_cat").value, "CAT9");
  assert.strictEqual(el("t_cat_other").style.display, "none");
  api.syncTruckFromForm();
  assert.strictEqual(S().truck.cat, "CAT9");
  S().stl.containers = [{ level: "ST", callsign: "GOLD ST1", division: "North", sector: "Gold", comms: "", units: [{ callsign: "CMDTRUCK 1A", cat: "CAT1", status: "AVL", crew: [{ role: "OIC", person: { id: "1", name: "Cmd OIC" } }], dtgFinish: "" }], containers: [] }];
  S().stl.units = [];
  api.renderSTL();
  assert.ok(el("st_unit_list").innerHTML.includes("CMDTRUCK 1A"), "Command should list trucks inside strike team");
  S().ops.directSectors = []; S().ops.divisions = []; S().ops.sector = ""; S().ops.division = "";
  api.openScanner("ops");
  api.processIncomingPayload(api.encodePacket({ t: "C", level: "SEC", callsign: "", sector: "Gold", division: "", comms: "", units: [{ t: "T", callsign: "LENIENT 1A", cat: "CAT1", status: "AVL", crew: [{ role: "CREW", person: { name: "Only Name" } }], alloc: { sector: "Gold", division: "" } }], containers: [] }));
  assert.ok(S().ops.directSectors.some(s => s.name === "Gold" && s.units.some(u => u.callsign === "LENIENT 1A")), "lenient sector packet not filed");
  api.processIncomingPayload(api.encodePacket({ t: "T", callsign: "STAGING 1A", cat: "CAT2", status: "AVL", crew: [], alloc: {} }));
  const staging = S().ops.directSectors.find(s => s.name === "Staging");
  assert.ok(staging && staging.units.some(u => u.callsign === "STAGING 1A"), "sector-less truck not staged");
  const goldIdx = S().ops.directSectors.findIndex(s => s.name === "Gold");
  api.selectOpsTargetByIndex(-1, goldIdx);
  assert.strictEqual(el("ops_sec").value, "Gold");
  assert.ok(String(el("ops_sec").style.outline || "").includes("#38bdf8"), "select should highlight sector field");
  console.log("bugfix round OK");

  // Quick update check: newer APP_VERSION shows banner, same version doesn't, throttle + dismiss work
  // (Runs before force-refresh tests: a real force-refresh navigates away, resetting its guard flag.)
  assert.strictEqual(api.versionGt("0.3.9-dev", "0.3.8-dev"), true);
  assert.strictEqual(api.versionGt("0.3.8-dev", "0.3.8-dev"), false);
  globalThis.location.protocol = "https:";
  globalThis.location.href = "https://firecard.test/OM_TCard.html";
  globalThis.navigator.onLine = true;
  globalThis.fetch = async () => ({ ok: true, text: async () => `const APP_VERSION = "${api.APP_VERSION}";` });
  assert.strictEqual(await api.checkForUpdate(true), false, "same version should not flag update");
  // Regression (banner loop): SW install/controllerchange events must not show
  // the banner by themselves — on first install (no controller at boot) even
  // when a newer version exists, and on update-to-same-version.
  globalThis.fetch = async () => ({ ok: true, text: async () => `const APP_VERSION = "${api.APP_VERSION}";` });
  assert.strictEqual(await api.swMayHaveUpdate(true), false, "controllerchange at same version should not flag update");
  assert.ok(!el("updateBanner").classList.contains("show"), "same-version controllerchange showed the banner (loop bug)");
  globalThis.fetch = async url => String(url).includes("version.json")
    ? { ok: true, json: async () => ({ version: "9.9.9" }) }
    : { ok: true, text: async () => `const APP_VERSION = "${api.APP_VERSION}";` };
  assert.strictEqual(await api.swMayHaveUpdate(false), false, "first-install controllerchange should not flag update");
  assert.ok(!el("updateBanner").classList.contains("show"), "first-install controllerchange showed the banner (loop bug)");
  assert.strictEqual(await api.swMayHaveUpdate(true), true, "controllerchange with a newer version should flag update");
  assert.ok(el("updateBanner").classList.contains("show"), "newer-version controllerchange should show banner");
  assert.ok(el("updateBannerText").textContent.includes("9.9.9"));
  // Concurrent checks (e.g. updatefound firing during reg.update()) dedupe to one run
  let versionFetches = 0;
  globalThis.fetch = async url => {
    if (String(url).includes("version.json")) { versionFetches++; return { ok: true, json: async () => ({ version: api.APP_VERSION }) }; }
    return { ok: true, text: async () => `const APP_VERSION = "${api.APP_VERSION}";` };
  };
  const [c1, c2] = await Promise.all([api.checkForUpdate(true), api.checkForUpdate(true)]);
  assert.strictEqual(c1, false); assert.strictEqual(c2, false);
  assert.strictEqual(versionFetches, 1, "concurrent update checks should dedupe to a single fetch");
  globalThis.fetch = async url => String(url).includes("version.json")
    ? { ok: true, json: async () => ({ version: "9.9.9" }) }
    : { ok: true, text: async () => `const APP_VERSION = "${api.APP_VERSION}";` };
  assert.strictEqual(await api.checkForUpdate(true), true);
  assert.ok(el("updateBanner").classList.contains("show"), "update banner should show");
  assert.ok(el("updateBannerText").textContent.includes("9.9.9"));
  assert.strictEqual(await api.checkForUpdate(), false, "non-force check inside 60s should throttle");
  api.dismissUpdateBanner();
  assert.ok(!el("updateBanner").classList.contains("show"));
  console.log("update check OK");

  // Force refresh: refuses offline/unreachable (saved copy kept), reloads when reachable
  let refreshed = false;
  globalThis.location.reload = () => { refreshed = true; };
  globalThis.navigator.onLine = false;
  alerts.length = 0;
  await api.forceRefreshApp();
  assert.ok(alerts.some(a => a.includes("offline")), "offline force-refresh should refuse");
  assert.ok(!refreshed);
  globalThis.navigator.onLine = true;
  globalThis.fetch = async () => { throw new Error("down"); };
  alerts.length = 0;
  await api.forceRefreshApp();
  assert.ok(!refreshed && alerts.some(a => a.includes("Couldn't reach")), "unreachable force-refresh should abort");
  globalThis.fetch = async () => ({ ok: true });
  await api.forceRefreshApp();
  assert.ok(refreshed, "online force-refresh should reload");
  console.log("force refresh OK");

  // Share-homepage QR + landing-page install instructions
  assert.strictEqual(api.HOMEPAGE_URL, "https://jellymun.github.io/Digital-T-Card");
  api.shareHomepageQR();
  assert.strictEqual(el("wireText").value, api.HOMEPAGE_URL);
  assert.ok(el("qrModal").classList.contains("open"), "share QR modal should open");
  const indexHtml = fs.readFileSync(require("path").join(__dirname, "..", "index.html"), "utf8");
  const installAt = indexHtml.indexOf("Install FireCard on your phone");
  assert.ok(installAt > -1 && installAt < indexHtml.indexOf("Build My Card"), "install instructions should sit at the top of index.html");
  assert.ok(indexHtml.includes("Add to Home Screen"));
  console.log("share QR + install instructions OK");

  console.log("ALL TESTS PASSED");
})().catch(e => { console.error("FAIL:", e); process.exit(1); });
