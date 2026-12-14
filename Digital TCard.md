# Fireground Digital T-Card & Resource Accountability System
**Master Technical & Operational Blueprint (v1.0 Core + v2.0 Roadmap)**

---

## 1. System Overview & Core Architecture
An offline-first Progressive Web App (PWA) designed to replace paper NSW RFS T-Cards with a digital, phone-to-phone accountability chain. It operates without mobile reception using compressed QR codes (static and multi-frame animated) and copy-paste SMS packets, while retaining full nested crew and shift data for Operations dashboards and post-incident Section 44 / brigade audit reconciliation.

### Key Architectural Principles
* **Offline-First PWA:** Pre-cached HTML/JS/CSS via Service Worker; persistent local storage in `IndexedDB`. Works reliably in zero-signal gullies and transitions seamlessly to Starlink/4G/SMS when connectivity is available.
* **Bi-Directional AIIMS Flow:**
  * **Top-Down:** Operations generates an *Allocation Packet* (`A`) defining the Incident ID, Division/Sector, Comms Plan, Shift Window, and Incident Secret Key. Field leaders scan this at Staging/Briefing.
  * **Bottom-Up:** Crews scan into Trucks $\rightarrow$ Trucks scan into Strike Teams / Task Forces / Sectors (which inherit the leader's location/sector) $\rightarrow$ Full nested hierarchies flow back up to Operations.
* **Zero Data Loss Upward:** Every command level retains the complete nested data of subordinate levels so Operations can export or ingest a complete incident dashboard and end-of-shift compliance records.
* **Snapshot Shift Tracking:** Replaces error-prone "live" status updates with explicit **Shift Windows (`Start DTG` + `Shift Hours` $\rightarrow$ `Expected Finish DTG`)**, point-in-time availability (`AVL`, `TSK`, `S/D`), and explicit **Crew Release** actions for multi-day rotations.
* **Cryptographic Packet Trust:** QR codes and SMS strings are signed with a short HMAC derived from the Incident Secret Key to prevent corrupted or unauthorized messages from injecting false orders.
* **Privacy by Design (Two-Stage Auto-Purge):** Automatically wipes crew Personally Identifiable Information (PII) 24 hours after shift release/finish, retaining only Crew Leader/OIC contact details for 7 days, while preserving an anonymized compliance/hours ledger so shift data is never lost.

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
| **Agency** | `agency` | Lookup | `"RFS"`, `"FRNSW"`, `"SES"`, `"FCNSW"`, `"NPWS"`, `"CONTRACT"`, `"AVN"` | Tier 1 (All) |
| **Highest Qualification** | `qual` | Int | `0`: Trainee, `1`: BF, `2`: VF, `3`: AF, `4`: CL, `5`: GL | Tier 1 (All) |
| **Driver Licence / RFD** | `lic` | Array[Int] | `0`: Nil/C, `1`: LR, `2`: MR, `3`: HR, `4`: HC, `5`: RFD (Off-road) | Tier 1 (All) |
| **Breathing Apparatus** | `ba` | Int | `0`: Nil, `1`: SFF (Structural FF), `2`: BAO (BA Operator) | Tier 1 & 2 (Counted up) |
| **Chainsaw** | `saw` | Int | `0`: Nil, `1`: TF (Tree Felling), `2`: TFT (Trim & Felling), `3`: DTF (Dangerous Tree) | Tier 1 & 2 (Counted up) |
| **Specialist Skills** | `spec` | Array[Str] | `"SWR"` (Swift Water), `"RAFT"` (Remote Area), `"SFA"` (Senior First Aid) | Tier 1 & 2 (Counted up) |
| **Dietary Code** | `diet` | Int | `0`: None, `1`: Vegetarian, `2`: Vegan, `3`: Gluten Free, `4`: Dairy Free, `5`: Halal/Kosher, `6`: Other | Tier 2 (Aggregated for catering) |
| **Dietary Note** | `dietNote` | String | Short allergy/medical food note (e.g., `"Coeliac"`) | Tier 2 (Purged @ +24h) |
| **Mobile Number** | `mobile` | String | Australian mobile format (`"0499655668"`) | Tier 1 (Purged @ +24h except OIC) |
| **Email Address** | `email` | String | Standard email string | Tier 3 (**Local / Admin CSV only**) |
| **Emergency Contact** | `iceName` / `icePhone` | String | Next-of-kin name & phone | Tier 2 (**Active OIC/STL only**; purged @ +24h) |
| **Critical Med Alert** | `medAlert` | String | Critical field medical alert (e.g., `"Anaphylaxis / EpiPen"`) | Tier 2 (**Active OIC/STL only**; purged @ +24h) |

**Compact Wire Format Example (~72 chars):**
`P|482910|Bob Graham|Main Arm|RFS|5|3,5|2|3|RAFT,SFA|3|0499655668`

---

### 2.2 Level 2: Truck / Appliance (`T`)
Retains physical vehicle metadata across multi-day deployments while isolating crew rosters and shift clocks inside an active `ShiftSession`.

| Section | Field | Key | Type | Allowed Values / Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Asset Identity** | **Record Type** | `t` | Const | `"T"` |
| *(Persists across multi-day deployment)* | **Callsign / Name** | `callsign` | String | Free text (e.g., `"MAIN ARM 1A"`) |
| | **Agency** | `agency` | Lookup | `"RFS"`, `"FRNSW"`, `"SES"`, `"FCNSW"`, `"NPWS"`, `"CONTRACT"`, `"AVN"` |
| | **Category / Type** | `cat` | Lookup | `"CAT1"`, `"CAT2"`, `"CAT6"`, `"CAT7"`, `"CAT9"`, `"PUMPER"`, `"PC"`, `"BULK"`, `"CMD"`, `"DOZER"`, `"PLANT"`, `"HELI"`, `"FAP"`, `"OTHER"` |
| | **Weight Class** | `weight` | Lookup | `"H"` (Heavy), `"M"` (Medium), `"L"` (Light) |
| | **CABA Sets** | `caba` | Int | `0` to `6` sets carried on appliance |
| | **Roof ID** | `roofId` | String | Aerial ID number (e.g., `"7812"`) |
| | **Truck Mobile** | `mobile` | String | Appliance / OIC contact number |
| | **Comms Fitted** | `comms` | Array[Str] | `"PMR"`, `"GRN"`, `"UHFCB"`, `"FG"` (Fireground) |
| | **Deploy Type / Days** | `reqType` / `dur` | Lookup | `REQ` / `ORG` / `SB` + `INST` / `2D` / `3D` / `5D` |
| **Location & Allocation** | **Parent Allocation** | `allocId` | String | Incident/Sector ID (overridden when attached to a Strike Team/Sector) |
| | **Location Object** | `loc` | Object | `{ street: Str, grid: Str, w3w: Str, lat: Num, lon: Num, source: "GPS"|"INHERITED" }` |
| **Active Shift Session** | **Status** | `status` | Lookup | `"AVL"` (Available), `"TSK"` (Tasked), `"S/D"` (Stood Down), `"REL"` (Crew Released), `"XFR"` (Transferred Out) |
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
| **IMT Command** | `imt` | Object | `{ ic: Person|null, ops: Person|null, plan: Person|null, log: Person|null }`[cite: 2] |
| **Staging Pool** | `staging` | Object | `CommandContainer` (`level: "STG"`) holding `AVL` unassigned units & single-role personnel[cite: 2] |
| **Air Operations** | `airOps` | Object | Optional `CommandContainer` (`level: "AIR"`) for Air Attack / Helibase resources[cite: 2] |
| **Divisions** | `divisions` | Array[Obj] | Array of `CommandContainer` (`level: "DIV"`) objects[cite: 2] |

---

## 3. Location Services & Coordinate Sharing
* **No Heavy Offline Map Tiles (v1.0):** Relies on existing RFS mapping tools for basemaps, keeping the PWA lightweight and fast.
* **Multi-Format Location Capture & Share:** Every Truck, Strike Team, and Sector card includes a **Location Bar** that resolves GPS coordinates offline (when GPS lock is available) or accepts manual entry, displaying and sharing:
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

---

## 6. Transport, Security & Hybrid Sync (QR + SMS + Cloud)

### 6.1 Compression & Cryptographic Signing (`HMAC`)
* **Encoding Pipeline:** Minified JSON $\rightarrow$ `Deflate` (`pako`) $\rightarrow$ **Base45** (QR Alphanumeric mode).
* **Packet Integrity & Trust:** Every QR code and SMS string (`RFS1:<frame>:<payload>:<hmac4>`) includes a 4-byte truncated `HMAC-SHA256` signature keyed with the Incident Secret Key (`secKey` from Operations' Allocation Packet). Receiving devices verify the signature and reject corrupted or spoofed SMS messages. (Personal `P` cards prior to incident attachment use a CRC-16 checksum).

### 6.2 Transfer Modes
* **Static QR Code:** Person $\rightarrow$ Truck (~75 bytes), Operations Allocation $\rightarrow$ Leader (~160 bytes), and single Truck $\rightarrow$ Strike Team/Sector (~420 bytes).
* **Animated Multi-Frame QR Stream:** Full Strike Team / Sector manifest (`1.5–4 KB`) streamed at 3–4 frames/sec for offline transfer to Operations.
* **Copy-Paste SMS Handover & Movement Alerts:**
  * Reassigning a truck between Strike Teams generates a copyable SMS string (`RFS1:...`) and marks the unit **Transferred Out (Greyed Out)** with an audit timestamp on the sender's board.
  * Tapping **Departing / Moving / Arrived / Released** queues a compact (`<= 160 char`) signed SMS packet so movement updates punch through marginal reception even when mobile data is down.
* **Opportunistic Cloud Sync (Starlink / 4G / ICC Wi-Fi):** Background `IndexedDB` Outbox automatically syncs full nested JSON to the Operations Cloud backend whenever data connectivity is detected.

---

## 7. Operations Control, Privacy & Role-Based PDF/CSV Reports

### 7.1 Operations Dashboard Controls
* **AIIMS Org Tree & Staging Pool:** Interactive view of Divisions, Sectors, Strike Teams, Task Forces, independent Appliances, and single-role IMT/Sector personnel[cite: 2].
* **Span-of-Control & Fatigue Alerts:** Flags any leader managing `> 7` units and groups all active appliances into shift-expiry buckets (`< 1 hr`, `1–3 hrs`, `3–6 hrs`, `6+ hrs`).

### 7.2 Role-Based Offline PDF / CSV Exports
1. **IAP Org & Comms Chart (Public / Field Briefing):** AIIMS structure, callsigns, leader/OIC names, radio channels, appliance counts, shift windows. *(Redacts all crew names, mobiles, Member IDs, and medical/dietary notes).*
2. **Operations Resource & Changeover Sheet:** Full appliance breakdown, capabilities (`BAO`, `DTF`, `SWR`, `RAFT`, `RFD`), and `dtgFinish` times. *(Redacts personal mobiles & medical notes).*
3. **Logistics & Catering Manifest:** Headcount per Sector/Staging + aggregated dietary totals (`Vegetarian`, `Vegan`, `GF`, `Dairy Free`, `Halal`, `Other`). *(Zero names/mobiles).*
4. **Restricted Nominated Roll / End-of-Shift Audit (Admin Only):** Full member numbers and shift hours for official agency ingestion; watermarked **RESTRICTED** and automatically locked once the `+24h` PII purge runs.

### 7.3 Two-Stage Privacy Auto-Purge (`IndexedDB` TTL)
* **Stage 1 (`dtgFinish / dtgReleased + 24 Hours`):** Overwrites and deletes `name`, `mobile`, `id`, `dietNote`, `iceName/Phone`, and `medAlert` for all general crew (`role != "OIC"` and `role != "LEADER"`). Retains OIC/Crew Leader Name, Callsign, and Mobile in a *"Post-Incident Follow-Up"* view, plus the anonymized End-of-Shift Compliance Ledger.
* **Stage 2