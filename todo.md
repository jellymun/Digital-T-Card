# FireCard — TODO / Next Work

Captured from raw context notes (2026-12-15). Updated 2026-12-16: §§1–4
shipped; only the deliberately deferred Sec.44/PII item remains open.
All items are in the single app file `OM_TCard.html` unless noted.

How to use: tick `- [x]` as each item ships, then move it to `CHANGELOG.md`
under **[Unreleased]** at release time. "Current state" = what the code does
today (checked 2026-12-15). "Open question" = decide before coding that item —
don't guess.

---

## 1. My Card — qualifications & specialist skills

### Qualifications (highest qualification)
New list, in order:

- [x] Firefighter (FF)
- [x] Village Firefighter (VF)
- [x] Advanced Firefighter (AF)
- [x] Crew Leader (CL)
- [x] Group Leader (GL)
- [x] Field Officer (FO)

Current state: `0 Trainee, 1 BF, 2 VF, 3 AF, 4 CL, 5 GL` in three selects
(`#p_qual` My Card, `#m_qual` manual crew, `#b_qual` Build-a-Truck crew)
plus `QUAL_LABELS` (used in roster skill strings).

- [x] Updated all three selects + `QUAL_LABELS`: Trainee(0) kept below FF, BF→FF at value 1, VF/AF/CL/GL keep 2–5, FO added at 6.
- [x] **Decision:** Trainee stays at value `0` below FF (new recruits / no qual yet); BF→FF at value `1` (rename, same rank); VF/AF/CL/GL keep values 2–5; FO is new value `6` at the top. Old packets/saved cards therefore keep their meanings except BF now reads FF.

### Specialist skills
New list:

- [x] First Aid Application (FAA)
- [x] Rural Fire Driver (RFD)
- [x] Trim and cross-cut Felled Trees (TFT)
- [x] Tree Falling Intermediate (TFI)
- [x] Tree Falling Fireline (TFF)
- [x] Breathing Apparatus Operator (BAO)
- [x] Structural Firefighter (SFF)
- [x] Remote Area Firefighter (RAFT)

Current state is split across four fields, so this is more than relabelling:

| New skill | Where it lives now |
|---|---|
| FAA | `#p_spec_chips` as `SFA` (Senior First Aid) |
| RFD | `#p_lic_chips` (driver licence chips: LR/MR/HR/HC/RFD) |
| TFT | `#p_ba`-style chainsaw select `#p_saw` value `2` (single-choice) |
| TFI | `#p_saw` value `1` is `TF` (Tree Felling) — likely rename/split |
| TFF | Not present (`#p_saw` value `3` is `DTF` Dangerous Tree) |
| BAO | `#p_ba` value `2` (single-choice vs SFF) |
| SFF | `#p_ba` value `1` |
| RAFT | `#p_spec_chips` (already correct) |

Also present now but **not** in the new list: `SWR` (Swift Water) in
`#p_spec_chips`.

- [x] **Decision:** consolidated — one multi-select specialist list (`spec`) is the single source. `ba`/`saw` fields are still written (derived) for older readers, and old data reads through `skillSet()` (BA→BAO/SFF, saw→TFI/TFT/TFF+DTF, lic RFD→RFD, SFA→FAA). SWR kept as a legacy chip so existing data is not lost.

- [x] **Decision (mapping):** `SFA→FAA`, `TF→TFI`, `DTF→TFF` (legacy DTF also read), `SWR` kept. New packets write canonical spec codes plus derived `ba`/`saw`.

- [x] Counters/roster updated (Strike + Command
      stat boxes count `ba === 2` / `saw > 0`) and the roster skill string
      (`QUAL_LABELS[p.qual]`, `BAO`, `SAW`, `...spec`).
- [x] Checked: legacy packets normalize via `skillSet()` (harness legacy-skills test); regenerated test-data uses canonical spec.
      sensibly after the change.

---

## 2. Truck card

### Duration
Current: `INST` Instant / `2D` / `3D` / `5D` (`#t_dur`).

- [x] Added **Swing Shift** (`SWG`) to Duration — label only; shift length still comes from the explicit Shift Length field.

- [x] **Decision (recorded in UI):** `INST` = single-shift deployment; `2D`/`3D`/`5D` = multi-day deployment; `SWG` = swing shift (hours set separately). Duration is a deployment label, independent of the 5/8/12h shift length.

### Comms fitted — defaults
Current chips (`#t_comms_chips`): `PMR`, `GRN`, `UHFCB`, `FG` (Fireground),
none ticked by default.

- [x] Default ticked: **PSN, Fireground, UHFCB**. Default unticked: **PMR**.
- [x] Add a `PSN` chip (doesn't exist yet).
- [x] **Decision:** keep `GRN` as its own unticked chip — PSN and GRN are different networks and must not be conflated.

- [x] **Decision (scope):** defaults apply to fresh Truck cards and Build-a-Truck trucks (`DEFAULT_COMMS`); existing saved trucks keep their ticked comms.

- [x] Checked: `emptyState().truck.comms` + chip init so a fresh card comes + chip init so a fresh card comes
      up pre-ticked without overwriting a saved card on reload.

### Remove 'Deploy type' from Truck → Operations
Current: `#t_req` select `ORG` / `REQ` / `SB` on the Truck card
(`truck.req`, default `ORG`; Build-a-Truck hardcodes `req: "ORG"`).

Definitions (from notes):

- **Required** — a particular resource is required or requested by a unit.
- **Organised** — the required resource has been organised or arranged.
- **Standby** — the organised resource has been placed on standby.

- [x] Removed Deploy Type from the Truck card UI (and stopped Build-a-Truck
      hardcoding it). It's an Operations-level marking, set on the unit
      in Operations, not by the truck.
- [x] Added Deploy Type marking per unit in Operations (see §3) using the
      definitions above.
- [x] **Decision:** keep `req` in the truck packet/state for backward compatibility (old packets import cleanly), just hidden on the Truck card; Operations owns it (select in the AIIMS unit node).

- [x] Checked old `FC1` truck packets carrying `req/dur` still import (packets harness).

---

## 3. Operations

### Resource status (applies to trucks, and sectors — see below)
New status set:

| Code | Meaning |
|---|---|
| E/R | Enroute — resource dispatched to an incident, not yet checked in |
| AVL | Available — at an incident, available at short notice |
| ALC | Allocated — working at an incident |
| S/D | Stood Down — stood down from the shift |
| U/S | Unserviceable — at an incident, unable to respond |

Current state: `AVL / TSK (Tasked) / S/D` in `#t_status` (Truck) and
`#bt_status` (Build-a-Truck); dashboard badge special-cases `TSK`.

- [x] Replaced the status options in both selects with E/R, AVL, ALC, S/D, U/S.
- [x] **Decision:** `TSK→ALC` migration applied on load (deep walk) and on truck import; badge/reports use the normalised code.

- [x] Updated anything that branches on the old codes (Ops dashboard badge
      colouring, reports that print status).

### Set status on sectors and trucks (in Operations)
Note as written: "need to back to set status Sectors and trucks" — read as:
Operations needs the ability to set status on sectors and on trucks.

Current state: status is only settable on the Truck card / Build-a-Truck.
Sector objects in Operations (`directSectors`, `divisions[].sectors`) have
no status field; Ops dashboard unit badges are read-only.

- [x] Added a sector status (same E/R…U/S set) editable in Operations.
- [x] Made truck/unit status editable from Operations (unit rows in the
      Generated Sections list and/or AIIMS dashboard), not just read-only.
- [x] Shown sector + unit status in the AIIMS structure tree (unit badge + sector meta).

### Moving units (Operations-level) — bigger piece of work
Current state: `transferTruckOut()` exists only inside Strike/Command
(greys the unit out as `XFR → dest`, emits SMS/QR). Operations cannot move
a unit between sectors/divisions itself.

- [x] **Scope (decided):** move a truck or strike team between sectors, divisions, and Staging from the Operations AIIMS tree. The moved object's `alloc` is re-stamped to the destination on the Operations copy.

- [x] **Decision:** when Ops moves a unit, only the Operations copy changes; field-held copies diverge until the next rescan (destination is stamped into `alloc` so the next export carries it). UI labels this on the move control.

- [x] Kept the existing Strike/Command Transfer Out flow working; reused it
      where it fits instead of building a parallel mechanism.

### IMT — add a person manually
Current state: each IMT card (Incident Control / Planning / Operations /
Logistics) has only **Allocate Me**, **Scan Person**, **Clear**
(`renderIMT()`). No manual entry — unlike the Truck roster, which already
has "Add crew manually".

- [x] Added manual person entry on each IMT card (name + member number
      required at minimum; reuse the manual-crew form pattern), feeding the
      same `allocatePersonToIMT()` path so audit logging still applies.
- [x] Checked: manual allocations show on AIIMS nodes + IAP report, same as
      scanned ones; duplicate/re-allocate handling unchanged.

### "Generated Division & Sector Sections" — deleting is too easy
Current state (verified in code):

- `removeOpsSector()` has **no confirmation at all** — one tap on `✕`
  deletes the sector, its attached units/containers included, silently.
- `removeOpsDivision()` has a generic confirm but doesn't say what goes
  with it (all its sectors, units, crew).

- [x] Added a real guard to both: confirm dialog naming the section and what
      will be lost (sector/division count, appliance count, crew count).
- [x] **Decision:** allow after explicit count confirm (implemented in the audit fixes) — blocking deletion entirely was rejected as friction; the confirm names appliance/crew counts. Undo/soft-delete still open below.

- [x] Undo implemented: deleting a division/sector snapshots it and an
      "↩ Undo delete" button appears in the Generated Sections header
      (single-level, in-memory — lost on page reload; upgrade to a
      persisted trash only if multi-delete recovery is ever needed).

### "📜 Allocation History (audit trail)" — manage the noise
Current state: capped at the last 200 entries (`addAuditEntry`), but
`renderIMT()` renders **every** entry, always fully expanded, inside the
IMT panel. On a big job that's a wall of text pushing everything down.

- [x] Collapsed by default: hide behind a toggle (e.g. "Show history (N)"),
      expanded only on demand.
- [x] Limit rendering: show latest ~20, with "show all" when wanted —
      don't rebuild 200 DOM rows on every IMT render.
- [x] **Decision:** keep recording always (audit purpose); UI collapse only. The 200-entry cap stays.

---

## 4. Agency free text, truck types, dashboard glance (added 2026-12-16)

- [x] Agency is pick-or-type (datalist) on My Card, manual crew, built
      crew/truck and IMT manual form: NSW Police, NSW Ambulance, Media,
      Essential Services added to the existing six; anything else can be
      typed. Whitespace normalised on save; dedupe keys collapse spaces.
- [x] Truck category expanded to the full T-Card set (CAT 1–19 incl.
      Pumper 10/11, Personnel Carrier 12, Bulk Water 13, Command 16,
      Comms 19, Dozer, Grader, Helicopter, Fixed Wing, Other) as
      pick-or-type; existing codes (`BULK`, `CMD`, `DOZER`) kept.
      No AWD/4x2 slash (decided: doesn't add value at this stage).
- [x] Truck disc letter derives from type (H/M/L/MU/10/11/PC/BW/C/19/D/G/
      HELI/FW); colour is decoration only, never the sole cue.
      Manual H/M/L only survives as fallback for Other/custom types.
- [x] AIIMS dashboard: sector + division headers show Pax totals and
      unit-type counts; Ops sector rows show Pax; unit rows show mini
      disc + friendly type label.
- [x] Command/Operations tabs hidden by default for a firefighter,
      enabled via persistent toggles in the ☰ menu (Functions). Defaults
      adopted: off for everyone (existing Command/Ops users turn them on
      once from the menu); disabling the active tab bounces to My Card;
      hiding never deletes saved data. Prefs live in `state.ui`, reset by
      Clear-all like everything else except My Card.

## 5. Data bigger than one QR (added 2026-12-16)

Measured against `test-data/`: people/starters fit one QR, but 8 of 11
trucks are 2.0–2.4k chars, strike teams 5.3–9.4k, sector 21k, division
22.9k — all paste-only under the old <1800-char single-QR limit.

- [x] Animated multi-frame QR (the blueprint §6.2 plan): packets
      ≥1800 chars are sliced into 800-char `FC1M|id|idx|total|chunk`
      frames cycled at 800ms on the sender; the scanner accumulates
      frames in any order (duplicates ignored), updates progress, and
      reassembles — the existing HMAC verifies the joined packet.
      Frames can also be pasted individually. Full-packet paste/SMS
      remains as fallback. Test QR sheet (`test-data.html`, generated
      from `test-data/test-data.template.html`) mirrors the sender.
- [x] Compression (decided: pako bundled inline, synchronous — the
      blueprint's original design): large non-person packets emit
      `FC2:` deflated packets (truck ~860 chars = 1 QR, strike ~1,488 =
      1 QR, sector ~2,392 = 3 frames, division ~2,520 = 4 frames).
      People/starters/small packets stay `FC1:` for old-install compat;
      `FC1:`/`RFS1:` decode forever. Python generator mirrors it
      (zlib) and fixtures regenerated.
- [ ] Field-check frame size/speed phone-to-phone (800 chars @ 260px,
      800ms cycle): if scans miss frames in glare/distance, drop chunk
      size to ~600 or slow the cycle. Logic is tested; optics aren't.
      (Less critical post-compression: most transfers are now 1 QR.)

## 6. Bugfix round (2026-12-16, reported from phone use)

- [x] Agency / truck Category-Type "dropdowns" were datalist inputs,
      which don't open reliably on mobile browsers. Replaced with real
      `<select>` + "Other…" free-text companion on all seven fields;
      custom values hydrate back into the Other box. (Also fixed My
      Card agency/qual/dietary being clobbered on reload by being set
      before options were populated.)
- [x] Qualification default is now FF (1); level 0 renamed
      Trainee → Other (`QUAL_LABELS` + options + test generator).
- [x] Strike/Command stat label "Sawyers" → "Chainsaw".
- [x] Command (and Strike) subordinate strike-team cards now list
      every truck in the team (disc, OIC, crew, shift end) instead of
      only a "[ST] callsign • N Units" tag. Hierarchy preserved.
- [x] Operations imports lenient: blank container callsign derived
      from sector/division, partial crew entries sanitised (name-only
      or ID-only crew kept with placeholders) instead of rejecting the
      whole STL return. Strict validation unchanged for Truck/Strike/
      Command scanners.
- [x] Sector-less single trucks scanned at Operations now file into a
      "Staging" sector (created on demand, alloc re-stamped) instead of
      bouncing — the unallocated/waiting pool, movable afterwards via
      the existing Move-to controls. Container packets without a
      sector still refuse (no phantom filing).
- [x] Sector "Select" button now scrolls to and highlights the Ops
      Division/Sector fields.
- [x] About section credit line added ("Made with OpenCode/OpenChamber,
      with MCP servers and skills").

## Deferred (removed from UI for now — revisit later)

- [ ] End-of-Shift Sec.44 Audit report + +24h PII Wipe buttons were removed
  from Operations ("can go for now, problem for another day", 2026-12-15).
  Dormant code retained (`generateReport('AUDIT')` branch and
  `runPrivacyPurge24h()`). Redesign the end-of-shift/purge UX properly,
  then re-add buttons. (Kept deferred deliberately on 2026-12-16 review —
  the dormant-code redesign is a separate job, not a quick button restore.)

## Suggested order

1. **Vocabulary first** (packet-visible, relabels ripple everywhere):
   My Card qualifications + specialist skills (§1), resource status codes
   (§3), comms defaults + PSN chip (§2), Duration swing shift (§2).
2. **Truck Deploy Type removal + Ops-level marking** (§2 → §3) — needs the
   status work nearby anyway.
3. **Quick safety wins in Operations:** delete guards, collapsible audit
   history. Small, stop data loss immediately.
4. **IMT manual entry** — small, reuses existing patterns.
5. **Bigger Operations work last:** Ops-level status setting on sectors/
   trucks, then moving units between sectors/divisions/staging.

## Release checklist (when items ship)

- [x] Bump `APP_VERSION` / `APP_WHATS_NEW` in `OM_TCard.html` (per change,
      per repo rule — currently `0.3.3-dev`).
- [x] Move shipped items into `CHANGELOG.md` [Unreleased]. `CACHE` in
      `sw.js` bumped only when `sw.js`/precached core list changes.
- [ ] Commit + tag at release time.
- [ ] Regenerate `test-data/` packets only if packet fields change
      (`python test-data/generate_test_data.py`) and smoke-test an old
      packet import from the previous version. (Latest rounds changed no
      packet fields — `packets.test.js` passes against existing fixtures.)
