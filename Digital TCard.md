# Fireground Digital T-Card & Resource Accountability System
**Master Technical & Operational Blueprint (v1.0 Core + v2.0 Roadmap)**

> **As-built revision — 2026-12-18 (app `0.3.11-dev`).** This document has
> been reconciled against the shipped single-file PWA (`OM_TCard.html`) and
> the worklist in `todo.md`. Where the original blueprint proposed something
> that was built differently, deferred, or rejected, the section now says so
> explicitly: **As-built** = shipped behaviour, **Deferred** = designed but
> not (yet) in the UI, **Rejected** = considered and decided against.
> `README.md` (operator-facing) and `CHANGELOG.md` (release history) remain
> the ground truth for day-to-day use; this file is the design rationale.

---

## 1. System Overview & Core Architecture
An offline-first Progressive Web App (PWA) designed to replace paper NSW RFS T-Cards with a digital, phone-to-phone accountability chain. It operates without mobile reception using compressed QR codes (static and multi-frame animated) and copy-paste SMS packets, while retaining full nested crew and shift data for Operations dashboards and post-incident Section 44 / brigade audit reconciliation.

### Key Architectural Principles
* **Offline-First PWA:** Pre-cached HTML/JS/CSS via Service Worker; saved state held **encrypted at rest** (AES-GCM via WebCrypto, per-device key stored separately) in local storage. Works reliably in zero-signal gullies; with connectivity it additionally gets live weather and client updates (§6.3) — data itself still moves phone-to-phone by QR/SMS packet, there is no cloud sync (§8).
* **Bi-Directional AIIMS Flow:**
  * **Top-Down:** Operations generates an *Allocation Packet* (`A`) defining the Incident ID, Division/Sector, Comms Plan, Shift Window, and Incident Secret Key. Field leaders scan this at Staging/Briefing.
  * **Bottom-Up:** Crews scan into Trucks $\rightarrow$ Trucks scan into Strike Teams / Task Forces / Sectors (which inherit the leader's location/sector) $\rightarrow$ Full nested hierarchies flow back up to Operations.
* **Zero Data Loss Upward:** Every command level retains the complete nested data of subordinate levels so Operations can export or ingest a complete incident dashboard and end-of-shift compliance records.
* **Snapshot Shift Tracking:** Replaces error-prone "live" status updates with explicit **Shift Windows (`Start DTG` + `Shift Hours` $\rightarrow$ `Expected Finish DTG`)**, point-in-time resource status (`E/R`, `AVL`, `ALC`, `S/D`, `U/S` — §2.2), and explicit **Crew Release** actions for multi-day rotations.
* **Cryptographic Packet Trust:** QR codes and SMS strings are signed with a short HMAC derived from the Incident Secret Key to prevent corrupted or unauthorized messages from injecting false orders.
* **Privacy by Design (Two-Stage Auto-Purge):** Automatically wipes crew Personally Identifiable Information (PII) 24 hours after shift release/finish, retaining only Crew Leader/OIC contact details for 7 days, while preserving an anonymized compliance/hours ledger so shift data is never lost. *(As-built note: saved state is AES-GCM encrypted at rest; the purge buttons/UX are currently **Deferred** — see §7.3/§8.)*
* **Compress Before You Chunk (As-built):** JSON packets are deflated with bundled `pako` before QR framing (§6), which shrank typical manifests ~8–10×. Animated multi-frame QR is the fallback transport, not the primary sizing strategy.
* **Real Controls on Phones (As-built):** List fields use genuine `<select>`s with an "Other…" free-text companion, never `<datalist>` (unreliable on mobile browsers). Role-based tab visibility (Command/Operations) is a persisted UI preference, not a security boundary — there are no accounts.
* **Lenient at Operations (As-built):** Operations imports sanitise blank callsigns/partial crew and park sector-less trucks in a Staging sector rather than bouncing field packets; Truck/Strike/Command scanners keep strict validation.

---

## 2. Data Schemas & Lookup Dictionaries

### 2.1 Level 1: Person (`P`)
Stored permanently on the firefighter's own phone (`My Card`). Transmitted to the Truck OIC via a single static QR code (~75–95 bytes).

| Field | Key | Type | Allowed Values / Lookup Codes | Privacy / Transfer Tier |
| :--- | :--- | :--- | :--- | :--- |
| **Record Type** | `t` | Const | `"P"` | Tier 1 (All) |
| **Member Number** | `id` | String | Unique RFS Member ID (e.g., `"482910"`) — *Primary Key* | Tier 1 (All) |
| **Full Name** | `name` | String | Free text (e.g., `"Bob Graham"`) | Tier 1 (Purged @ +24h except OIC) |
| **Brigade** | `brigade` | String | Free text (e.g., `"Main Arm"`) | Tier 1 (All) |
| **Agency** | `agency` | String (pick-or-type) | Suggestions: `"RFS"` (NSW RFS), `"SES"`, `"NPWS"`, `"FCNSW"` (Forestry), `"CONTRACT"`, `"NSW Police"`, `"NSW Ambulance"`, `"Media"`, `"Essential Services"`, `"FRNSW"` (NSW FRNSW, listed last); any other free text accepted via an "Other…" companion field, whitespace-normalised on save. Real `<select>`, never `<datalist>` (mobile-unreliable). | Tier 1 (All) |
| **Highest Qualification** | `qual` | Int | `0`: Other, `1`: FF (Firefighter — **default for new cards**), `2`: VF, `3`: AF, `4`: CL, `5`: GL, `6`: FO (Field Officer) | Tier 1 (All) |
| **Driver Licence** | `lic` | Array[Str] | `"LR"`, `"MR"`, `"HR"`, `"HC"` (RFD moved to specialist skills; legacy RFD in `lic` still reads through) | Tier 1 (All) |
| **Specialist Skills** | `spec` | Array[Str] (multi-select, single source) | `"FAA"` First Aid Application, `"RFD"` Rural Fire Driver, `"TFT"` Trim & Cross-cut Felled Trees, `"TFI"` Tree Falling Intermediate, `"TFF"` Tree Falling Fireline, `"BAO"` Breathing Apparatus Operator, `"SFF"` Structural Firefighter, `"RAFT"` Remote Area Firefighter, `"SWR"` (kept legacy chip) | Tier 1 & 2 (Counted up) |
| *(legacy, derived on write)* **Breathing Apparatus / Chainsaw** | `ba` / `saw` | Int | Still written derived from `spec` for older readers (`BAO→2`, `SFF→1`; `TFI→1`, `TFT→2`, `TFF→3`). On read, legacy fields fold into `spec` via `skillSet()`: `SFA→FAA`, `TF→TFI`, `DTF→TFF` (DTF also read), lic `RFD→RFD`. One person may hold BAO + SFF + chainsaw skills simultaneously. | Tier 1 & 2 |
| **Dietary Code** | `diet` | Int | `0`: None, `1`: Vegetarian, `2`: Vegan, `3`: Gluten Free, `4`: Dairy Free, `5`: Halal/Kosher, `6`: Other | Tier 2 (Aggregated for catering) |
| **Dietary Note** | `dietNote` | String | Short allergy/medical food note (e.g., `"Coeliac"`) | Tier 2 (Purged @ +24h) |
| **Mobile Number** | `mobile` | String | Australian mobile format (`"0499655668"`) | Tier 1 (Purged @ +24h except OIC) |
| **Email Address** | `email` | String | Standard email string | Tier 3 (**Local / Admin CSV only**) |
| **Emergency Contact** | `iceName` / `icePhone` | String | Next-of-kin name & phone | Tier 2 (**Active OIC/STL only**; purged @ +24h) |
| **Critical Med Alert** | `medAlert` | String | Critical field medical alert (e.g., `"Anaphylaxis / EpiPen"`) | Tier 2 (**Active OIC/STL only**; purged @ +24h) |

**Wire format (as-built):** person packets are `FC1:<base64(JSON)>:<hmac4>` — typically ~300 chars, never compressed (maximum compatibility with older installs). See §6 for the full packet layer.

---

### 2.2 Level 2: Truck / Appliance (`T`)
Retains physical vehicle metadata across multi-day deployments while isolating crew rosters and shift clocks inside an active `ShiftSession`.

| Section | Field | Key | Type | Allowed Values / Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Asset Identity** | **Record Type** | `t` | Const | `"T"` |
| *(Persists across multi-day deployment)* | **Callsign / Name** | `callsign` | String | Free text (e.g., `"MAIN ARM 1A"`) |
| | **Agency** | `agency` | Lookup | `"RFS"`, `"FRNSW"`, `"SES"`, `"FCNSW"`, `"NPWS"`, `"CONTRACT"`, `"AVN"` |
| | **Category / Type** | `cat` | String (pick-or-type) | `CAT1`–`CAT9`, `CAT10`/`CAT11` Pumper, `CAT12` Personnel Carrier, `BULK` Bulk Water (CAT 13), `CMD` Command (CAT 16), `CAT19` Communications, `DOZER`, `GRADER`, `HELI`, `FIXED` Fixed Wing, `OTHER` — plus any free-typed type (e.g. Ambulance) via an "Other…" field. Known codes snap to canonical form (`cat 1` → `CAT1`). The T-Card disc letter is **derived** from type (H/M/L/MU/10/11/PC/BW/C/19/D/G/HELI/FW); colour is decoration only, never the sole cue, and there is deliberately no AWD/4x2 slash distinction. Legacy weight survives only as fallback for Other/custom types. |
| | **Weight Class** | `weight` | Lookup | `"H"` (Heavy), `"M"` (Medium), `"L"` (Light) |
| | **CABA Sets** | `caba` | Int | `0` to `6` sets carried on appliance |
| | **Roof ID** | `roofId` | String | Aerial ID number (e.g., `"7812"`) |
| | **Truck Mobile** | `mobile` | String | Appliance / OIC contact number |
| | **Comms Fitted** | `comms` | Array[Str] | `"PSN"`, `"FG"` (Fireground), `"UHFCB"`, `"GRN"`, `"PMR"`. **Defaults ticked: PSN + Fireground + UHFCB; PMR (and GRN) unticked.** GRN kept as its own unticked chip — PSN and GRN are different networks. Defaults apply to fresh/built trucks; saved trucks keep their ticks. |
| | **Deploy Type / Days** | `req` / `dur` | Lookup | `dur`: `INST` (single shift) / `2D` / `3D` / `5D` / `SWG` (swing shift; hours set separately). `req` is **not set on the Truck card** (as-built): Deploy Type is an Operations-level marking on the unit — `REQ` Required (a resource is required/requested by a unit), `ORG` Organised (arranged), `SB` Standby (placed on standby). The field still travels in truck packets for compatibility; Operations owns it (§3). |
| **Location & Allocation** | **Parent Allocation** | `allocId` | String | Incident/Sector ID (overridden when attached to a Strike Team/Sector) |
| | **Location Object** | `loc` | Object | `{ street: Str, grid: Str, w3w: Str, lat: Num, lon: Num, source: "GPS"|"INHERITED" }` |
| **Active Shift Session** | **Status** | `status` | Lookup | Resource status set: `"E/R"` Enroute (dispatched, not yet checked in), `"AVL"` Available (at incident, short notice), `"ALC"` Allocated (working at incident), `"S/D"` Stood Down, `"U/S"` Unserviceable (at incident, unable to respond). Legacy `"TSK"` migrates to `"ALC"` on load/import. Settable on the Truck card **and in Operations** per unit; sectors carry the same status set (§3). Transferred-out units display `XFR → dest` instead of a status. |
| *(Resets on Crew Release)* | **Task / Assignment** | `task` | String | Free text (e.g., `"BURRINYAH DRIVE STAGING AREA"`)[cite: 1] |
| | **Start DTG** | `dtgStart` | ISO / DTG | Current crew shift start timestamp |
| | **Shift Length** | `shiftHrs` | Float | Quick-select `5`, `8`, `12`, or custom hours |
| | **Expected Finish** | `dtgFinish` | ISO / DTG | Auto-calculated (`dtgStart + shiftHrs`) for changeover/fatigue flags |
| | **Crew Roster** | `crew` | Array[Obj] | `[{ role: "OIC"|"DRV"|"CREW", person: <PersonObject> }]` (Manual seat assignment, 1–6 members) |
| | **Checklist Flags** | `checks` | Object | `{ imasafer: "GREEN"|"RESTRICTED", laces: ISO|null, waterOk: Bool, fuel: Str }` |
| **Audit & History** | **Completed Shifts** | `shiftHistory` | Array[Obj] | Archived shifts (`dtgStart`, `dtgReleased`, headcount, member IDs until +24h wipe) |
| | **Transfer Log** | `transfer` | Object | `{ toUnit: String, timestamp: ISO }` (populated if transferred out) |

---

### 2.3 Top-Down Allocation Packet (`A`)
Generated by **Operations** (or **Staging**) and scanned by Sector Leaders, Strike Team Leaders, or independent Appliances. Can ingest official RFS Incident GeoJSON metadata for incident ID, name, and sector labels.

| Field | Key | Type | Description |
| :--- | :--- | :--- | :--- |
| **Record Type** | `t` | Const | `"A"` |
| **Incident ID & Name** | `incId` / `incName` | String | e.g., `"INC-2026-884"` / `"Blue Mountains Complex"` |
| **Incident Secret Key** | `secKey` | String | 6-char random secret used to generate & verify packet HMAC signatures |
| **Division & Sector** | `division` / `sector` | String | e.g., `"North Division"` / `"Sector A"` (from AIIMS structure)[cite: 2] |
| **Comms Plan** | `comms` | Object | `{ cmd: "GRN 204", tac: "PMR 12", fg: "UHFCB 10 / FG 4" }` |
| **Sector Location** | `loc` | Object | `{ street: Str, grid: Str, w3w: Str, lat: Num, lon: Num }` (inherits down to attached units) |
| **Shift Window** | `dtgStart` / `dtgFinish` | ISO / DTG | Standard shift window for that sector |

---

### 2.4 Level 3 & 4: Flexible AIIMS Command Container (`C`)
Polymorphic container used by **Strike Team Leaders**, **Task Force Leaders**, **Sector Leaders**, and **Divisional Commanders**. Supports self-assignment of the leader's own command vehicle, promotion from Strike Team Leader to Sector Leader, and arbitrary nesting.

| Field | Key | Type | Description |
| :--- | :--- | :--- | :--- |
| **Record Type** | `t` | Const | `"C"` |
| **Container Level** | `level` | Lookup | `"ST"` (Strike Team), `"TF"` (Task Force), `"SEC"` (Sector), `"DIV"` (Division)[cite: 2] |
| **Callsign / Name** | `callsign` | String | e.g., `"NORTH 12A"` or `"SECTOR A"` |
| **Allocation Link** | `alloc` | Object | Top-down `AllocationPacket` (`A`) from Operations (overrides local sector/comms if present) |
| **Leader Contact** | `ldrName` / `ldrMobile` | String | Commanding officer name & mobile |
| **Self Command Unit** | `selfUnit` | Object | `Truck` (`T`) object for the leader's own command vehicle & crew so their headcount/skills/hours are captured |
| **Leader Location** | `loc` | Object | `{ street: Str, grid: Str, w3w: Str, lat: Num, lon: Num }` — automatically propagates to subordinate Trucks upon attachment unless overridden by Operations |
| **Status & Shift** | `status` / `dtgStart` / `dtgFinish` | Lookup / ISO | Container shift window; UI highlights earliest subordinate `Truck.dtgFinish` |
| **Child Trucks** | `trucks` | Array[Obj] | Direct `Truck` (`T`) objects attached to this container[cite: 2] |
| **Child Containers** | `containers` | Array[Obj] | Nested `CommandContainer` (`C`) objects (e.g., multiple Strike Teams inside `Sector A`)[cite: 2] |

---

### 2.5 Level 5: Operations / Incident Control Object (`I`)
Top-level container managed offline by the Operations Officer / Staging Officer.

| Field | Key | Type | Description |
| :--- | :--- | :--- | :--- |
| **Record Type** | `t` | Const | `"I"` |
| **Incident Meta** | `incId` / `incName` / `secKey` | String | Incident ID, Name, and HMAC Secret Key (can import from RFS Incident GeoJSON feed) |
| **IMT Command** | `imt` | Object | `{ ic: Person|null, ops: Person|null, plan: Person|null, log: Person|null }` — allocated by My Card pull, QR scan, **or manual person form** (full entry incl. specialist skills); every allocate/replace/clear is audit-logged (§7.1). |
| **Staging / Unallocated** | `directSectors` entry | Sector object | As-built there is no separate `STG` container type: sector-less single trucks scanned at Operations file into a lazily created direct sector named **"Staging"** (alloc re-stamped), movable to a real sector afterwards. Container packets without a sector still refuse (no phantom filing). |
| **Per-sector status/comms** | `status` / `comms` (per sector & division) | Lookup / String | Sectors and divisions carry their own status (same E/R…U/S set) and comms plan, editable in Operations and carried in starter QRs. |
| **Air Operations** | `airOps` | Object | Optional `CommandContainer` (`level: "AIR"`) for Air Attack / Helibase resources[cite: 2] |
| **Divisions** | `divisions` | Array[Obj] | Array of `CommandContainer` (`level: "DIV"`) objects[cite: 2] |

---

## 3. Location Services & Coordinate Sharing
* **No Heavy Offline Map Tiles (v1.0):** Relies on existing RFS mapping tools for basemaps, keeping the PWA lightweight and fast.
* **Multi-Format Location Capture & Share:** Every Truck, Strike Team, and Sector card includes a **Location Bar** that resolves device location (GNSS: GPS/Galileo/GLONASS/BeiDou, via the browser's geolocation API) or accepts manual entry, displaying and sharing:
  1. **Street / Road Location** (e.g., *Burrinyah Drive Staging Area*)[cite: 1]
  2. **6-Figure / 8-Figure Grid Reference** (MGA / GDA2020)
  3. **what3words (`///word.word.word`)**
  4. **1-Tap Share Location:** Copies or sends a clean formatted SMS/QR location pin to incoming relief trucks, Bulk Water, or Sector Leaders.
* **Hierarchy Override Rule:** Operations' `AllocationPacket` overrides Sector location; when a Truck attaches to a Strike Team, the Truck inherits the Strike Team Leader's active location until detached or reallocated.

---

## 4. Multi-Day Crew Rotations & End-of-Shift Reporting
* **Release Crew Workflow:**
  1. At shift end, the Truck OIC or Strike Team Leader taps **Release Crew**.
  2. Active crew members are stamped with `dtgReleased`, moved to `shiftHistory[]`, and the Truck's active headcount and shift countdown flags reset to `0` (`AVL — Relief Pending`).
  3. Incoming relief crew scan their `P` QR codes onto the existing Truck, set the new `Start DTG` + `Shift Hours`, and rescan the updated `T` QR code up to the Strike Team/Sector Leader.
  4. The Leader's device matches `callsign`, archives the outgoing shift, resets shift countdown alerts, and displays the new crew.
* **End-of-Shift Audit & Reconciliation Report (Preventing Lost Data):**
  * Immediately upon tapping **Release Crew**, the app generates an **End-of-Shift Summary Record** (Appliance Callsign, Agency, Incident ID, Sector, Crew Headcount, Member Numbers, Shift Start/Release DTGs, Total Hours) exportable via QR, SMS, Cloud sync, or local PDF/CSV so brigade attendance and Section 44 / incident hours are captured before anyone leaves the staging area.

---

## 5. OIC & Strike Team Leader Tactical Field Tools

### 5.1 Fireground Weather & Heat Stress Forecast (`10:00 AM` & `3:00 PM`)
* Displays localized `1000 hrs` and `1500 hrs` fire-weather checkpoints (Temp, RH%, Wind Speed/Direction/Gusts, Fire Danger Rating) and a calculated **Heat Stress Risk Level** (`LOW` / `MODERATE` / `HIGH` / `EXTREME` adjusted for structural/bush PPE).
* Populated via Cloud sync (Starlink/4G), Operations Allocation QR, or manual OIC/STL field observations; triggers hydration/rehab rotation prompts during `HIGH`/`EXTREME` windows.

### 5.2 Bi-Directional Safety Checklists & `CAN` Sitrep Reminders
* **`IMASAFER` Crew Fitness Check:** Pre-shift check (*Illness, Medication, Stress, Alcohol/drugs, Fatigue, Expertise, Review*)[cite: 3]. Rolls up as an anonymized status (`GREEN 6/6` or `RESTRICTED: 1`) without leaking personal medical reasons.
* **Appliance Readiness:** Tracks **Protective Water Supply (`>= 25%` minimum burnover reserve)**[cite: 3], fuel level, comms channels, and hazard checks (powerlines, overhead trees, bridges)[cite: 3].
* **Sector `SMEAC` & `LACES` Briefing:** Interactive checklist (*Lookouts, Awareness, Comms, Escape Routes, Safety Zones*)[cite: 3]. Checking off `LACES` stamps a verification timestamp visible on the Strike Team/Sector Leader's board.
* **Optional `CAN` Sitrep Timer & Prompt Card:**
  * User-configurable reminder timer (e.g., every `60 mins`, `2 hrs`, or `Off`).
  * When triggered, displays a quick-reference **CAN Briefing Card** (**C**onditions: fire behaviour/weather; **A**ctions: containment/asset protection; **N**eeds: relief/water/plant)[cite: 3] with a 1-tap form to log or send via SMS/QR.
* **Emergency Warning & Readback Log:** Full-screen high-contrast alert banner to log receipt timestamp, confirm radio readback, trigger a **1-Tap PAR (Personnel Accountability Report)** check across all attached units, and record fallback actions[cite: 3].

> **As-built status:** the `CAN` Sitrep feature was **removed entirely**; the IMASAFER/H₂O/LACES/SMEAC checklist chips were **removed from the UI** pending a better design (the `checks` data field still travels in truck packets). The critical-info banner, readback log and 1-Tap PAR remain. Checklist UI redesign is **Deferred** (§8).

---

## 6. Transport, Security & Hybrid Sync (QR + SMS + Cloud)

### 6.1 Compression & Cryptographic Signing (`HMAC`) — As-built
* **Encoding Pipeline (as-built):** JSON $\rightarrow$ (large non-person packets only) `Deflate` via **bundled synchronous `pako`** (level 9) $\rightarrow$ **base64** $\rightarrow$ packet string. Two prefixes:
  * `FC1:<base64(JSON)>:<hmac4>` — people, starters, and any small packet. Maximum compatibility: every install can always take a My Card QR.
  * `FC2:<base64(deflate(JSON))>:<hmac4>` — large truck/container packets (JSON ≥ 1,000 chars, never `t:"P"`). Older installs reject these with a clear "update first" error.
  * `RFS1:` (legacy prefix) still decodes. Email fields are stripped at any depth before encoding.
  * **Base45 was considered and not adopted:** in the byte-mode QR our bundled generator emits, Base45 is *less* efficient than base64; raw-binary QR would save only the ~33% base64 overhead at the cost of fragile non-text decoding through jsQR. Measured effect of deflate on test fixtures: truck 2,373→~860 chars, strike team 9,377→~1,488, sector 21,001→~2,392, division 22,917→~2,520. (`pako` chosen over the async `CompressionStream` API to keep `encodePacket` synchronous and work on older browsers.)
* **Packet Integrity & Trust:** Every QR code and SMS string (`FC1:`/`FC2:`/`RFS1:` + payload + 4-char truncated signature) is keyed with the Incident Secret Key (`secKey` from Operations' Allocation Packet). Receiving devices verify the signature and reject corrupted or spoofed messages. Person (`P`) packets and bootstrap starters without a key are exempt, as before. The signature is a corruption checksum, not strong anti-forgery protection.

### 6.2 Transfer Modes — As-built
* **Static QR Code:** the default whenever the packet is < 1,800 chars — after compression that covers people (~300), starters (~500), full trucks (~850) and whole strike teams (~1,500).
* **Animated Multi-Frame QR Stream (implemented):** packets ≥ 1,800 chars are sliced into 800-char `FC1M|<id>|<idx>|<total>|<chunk>` frames (raw slices of the packet string) cycled at 800ms from the QR modal. The receiver's scanner accumulates frames **in any order** (duplicates ignored), shows progress (e.g. "received 12/27"), reassembles the exact packet string, and the normal HMAC-verified import runs. Frames can also be pasted individually into the scanner. Post-compression a sector is ~3–4 frames and a division ~4. *Open field check (`todo.md` §5): confirm chunk size/cycle speed phone-to-phone in glare; logic is test-covered, optics are not.*
  * **JabCode (ISO/IEC 23634:2022) was evaluated and rejected for now:** colour modules give ~3 bits/module, but there is no mature browser detector (the only JS implementation is experimental, detector-less, and unverified against the reference encoder), colour classification is fragile under glare/white-balance/night filters, and compression already solved the capacity problem inside battle-tested QR. Revisit only behind the spike criteria in §8.
* **Copy-Paste SMS Handover & Movement Alerts:**
  * Reassigning a truck between Strike Teams generates a copyable packet string and marks the unit **Transferred Out (Greyed Out)** with an audit timestamp on the sender's board.
  * Tapping **Departing / Moving / Arrived / Released** queues a compact (`<= 160 char`) signed SMS packet so movement updates punch through marginal reception even when mobile data is down.
* **Share-by-QR (as-built):** ☰ menu → "Share FireCard (QR code)" displays a scannable QR of the home page (`https://jellymun.github.io/Digital-T-Card`) for passing the app phone-to-phone; install instructions lead the landing page.
* **Opportunistic Cloud Sync (Starlink / 4G / ICC Wi-Fi):** **Deferred / not implemented.** There is no server, account, or outbox sync in the shipped app — data lives on each phone and moves by QR/paste/SMS only (plus opportunistic file sharing outside the app). Any future backend is a separate architecture decision (§8).

### 6.3 Client Updates (As-built)
* Page loads are **network-first** online (fresh HTML fetched, then re-cached for offline); offline reopening serves the cached copy by design.
* The client checks quickly on boot (service-worker `update()` + a cache-bypassing fetch of the tiny **`version.json`** tracking file at the repo root, whose `version` must match `APP_VERSION` on every bump — test-enforced), and again on window focus/visibility (60s throttle), falling back to scraping `APP_VERSION` from the page where `version.json` is absent. `sw.js` bypasses its cache for `version.json` so the check is never stale.
* A newer version shows a **dismissible banner** (Refresh / Later) — never an auto-reload mid-incident. ☰ → "Refresh to latest version" force-checks, clears CacheStorage and reloads cache-busted; saved data (localStorage/IndexedDB) is untouched and the action refuses while offline/unreachable so it cannot strand a phone without a cached copy. Standalone downloaded `.html` copies cannot self-update (no service worker on `file://`).

---

## 7. Operations Control, Privacy & Role-Based PDF/CSV Reports

### 7.1 Operations Dashboard Controls
* **AIIMS Org Tree & Staging Pool:** Interactive view of Divisions, Sectors, Strike Teams, Task Forces, independent Appliances, and single-role IMT/Sector personnel[cite: 2].
* **Span-of-Control & Fatigue Alerts:** Flags any leader managing `> 7` units and groups all active appliances into shift-expiry buckets (`< 1 hr`, `1–3 hrs`, `3–6 hrs`, `6+ hrs`).
* **At-a-glance sector/division headers (as-built):** unit count, **total Pax**, and grouped **type counts** (friendly labels, e.g. `CAT 1 ×2 · Bulk Water ×1`) using a derived type disc per unit; Ops sector rows likewise show Pax.
* **Operations-owned markings (as-built):** resource status (E/R…U/S) and Deploy Type (REQ/ORG/SB) are settable per unit and status per sector/division directly in the AIIMS tree; units/teams can be **moved** between sectors, divisions and Staging from Operations (field copies pick up the new alloc on next rescan). Sector-less single trucks park in **Staging** (§2.5).
* **Delete safety (as-built):** section deletes require a count-bearing confirm (sectors, appliances, crew affected) and offer single-level **Undo** afterwards (in-memory snapshot).
* **IMT allocations & audit (as-built):** IMT cards support My Card pull, QR scan, and **manual person entry**; every allocate/replace/clear is audit-logged. The Allocation History is collapsed by default (latest 20, expandable to all; 200-entry cap retained — recording is always on), mirrored on the dashboard with an email-as-record export.
* **Lenient Ops import (as-built):** blank container callsigns are derived from sector/division and partial crew entries sanitised rather than rejecting whole field packets (§1).

### 7.2 Role-Based Offline PDF / CSV Exports
1. **IAP Org & Comms Chart (Public / Field Briefing):** AIIMS structure, callsigns, leader/OIC names, radio channels, appliance counts, shift windows. *(Redacts all crew names, mobiles, Member IDs, and medical/dietary notes).*
2. **Operations Resource & Changeover Sheet:** *(As-built status: superseded — the shipped exports are the IAP chart and the rebuilt Logistics manifest below; there is no separate changeover sheet.)*
3. **Logistics & Catering Manifest (as-built):** Totals table plus per-IMT/division/sector/truck breakdown with headcount, dietary needs per person, and friendly type labels. *(Names appear in the on-device manifest; mobiles/medical notes redacted from circulated copies as before.)*
4. **Restricted Nominated Roll / End-of-Shift Audit (Admin Only):** **Deferred.** The Sec. 44 audit report button was removed from the UI pending a proper redesign; the dormant `AUDIT` export code is retained in the file. Same for the simulated purge (§7.3). Neither is reachable in the shipped UI today.

### 7.3 Two-Stage Privacy Auto-Purge — Deferred design (not active in the shipped UI)
* **Stage 1 (`dtgFinish / dtgReleased + 24 Hours`):** Overwrites and deletes `name`, `mobile`, `id`, `dietNote`, `iceName/Phone`, and `medAlert` for all general crew (`role != "OIC"` and `role != "LEADER"`). Retains OIC/Crew Leader Name, Callsign, and Mobile in a *"Post-Incident Follow-Up"* view, plus the anonymized End-of-Shift Compliance Ledger.
* **Stage 2 (design intent):** After the follow-up retention window, wipe the retained OIC/leader contact details as well, leaving only the anonymized compliance ledger.
* **As-built status:** the "Simulate +24h PII Wipe" button was removed from Operations (2026-12-15, "problem for another day"); the purge walk code (`runPrivacyPurge24h()`) remains dormant in the file and there is **no automatic TTL** in the shipped app. Saved state *is* encrypted at rest today (AES-GCM via WebCrypto, per-device key stored separately) — that part of the privacy design is live; the purge lifecycle awaits a UX redesign (§8).

---

## 8. As-Built Decisions & Deferred Register (2026-12-18)

Reconciled from `todo.md` (worklist) and `CHANGELOG.md` (release history) at app `0.3.11-dev`. Anything below marked Deferred is intentionally **not** in the shipped UI — do not mistake dormant code or this blueprint's earlier proposals for live features.

### Shipped since the original blueprint
Qualification set `Other/FF/VF/AF/CL/GL/FO` (default FF) · consolidated specialist-skill model with legacy read-mapping · pick-or-type Agency and truck Category/Type (real selects + "Other…", never datalists) · full CAT-type list with type-derived disc (colour decorative only, no 4x2 slash) · comms defaults PSN/Fireground/UHFCB ticked · Swing Shift duration · Deploy Type moved to Operations · resource status E/R·AVL·ALC·S/D·U/S (TSK→ALC) settable on trucks *and* sectors in Operations · unit/team moves in Operations · Staging fallback sector · IMT manual allocation + collapsed audit history (latest 20/all, dashboard mirror, email record) · delete confirm-with-counts + Undo · dashboard Pax/type-count glance · `pako`-deflated `FC2:` packets (FC1 preserved for people/small/legacy) · animated multi-frame QR (`FC1M` framing) · share-homepage QR + landing-page install instructions · Command/Strike cards list every truck in subordinate teams · tab visibility prefs (Command/Operations off by default, menu-enabled) · `version.json` update tracking + boot/focus checks + dismissible banner + manual force-refresh · standalone test QR sheet (`test-data.html`) with FC2 fixtures · browser QA checklist (`tests/CHECKLIST.md`, Playwright MCP pass).

### Deferred (designed or coded, deliberately not live)
- **End-of-shift Sec. 44 audit report + PII purge UX** — buttons removed 2026-12-15; dormant code retained; needs a proper redesign before re-adding (§7.3).
- **Safety checklist UI** (IMASAFER/H₂O/LACES/SMEAC/CAN) — chips and CAN feature removed from the UI; `checks` data still travels in packets (§5.2).
- **Cloud/opportunistic sync** — no server, accounts, or outbox; QR/paste/SMS only (§6.2). A backend (relay or WebRTC/file-share tricks) is a separate architecture decision.
- **Animated-QR field optics** — chunk size (800) and cycle (800ms) are educated guesses; phone-to-phone field check in glare/distance still open (`todo.md` §5). Post-compression most transfers are a single QR, which de-risks this.
- **Release process** — trunk runs `-dev` versions with a matching `version.json`; cutting `1.0` (drop `-dev`, bump SW cache, tag) is still a pending release-day job.

### Rejected (considered, decided against)
- **JabCode (ISO/IEC 23634:2022)** — no mature browser detector, experimental unverified JS decoder, colour-classification fragility in field conditions; compression solved capacity inside QR instead. Revisit only if a spike shows >90% first-scan success screen-to-camera across phone pairs in daylight/glare/low light, with a verified detector.
- **Base45 packet encoding** — the original §6.1 proposal; less efficient than base64 under our byte-mode QR generator (§6.1).
- **Datalist dropdowns** — unreliable on mobile browsers; replaced by select + "Other…" (§2.1/§2.2).
- **4x2 slash / colour-only type coding on the disc** — slash adds no value at this stage; letters carry the meaning for colour-blind users (§2.2).
- **"Download app to phone (.html)" menu button** — removed; Install app / Add to Home Screen is the supported path (standalone copies also can't self-update).