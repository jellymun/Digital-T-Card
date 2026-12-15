# Changelog

All notable changes to FireCard are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com), and versions follow
[Semantic Versioning](https://semver.org): breaking changes bump MAJOR,
new features bump MINOR, fixes bump PATCH. While pre-1.0, minor bumps may
contain breaking changes.

## How to cut a release

All dates in this file use ISO format (`YYYY-MM-DD`).

**Every app-changing commit bumps the version** (in the same commit):

1. Bump the patch number in `APP_VERSION` in `OM_TCard.html`, keeping the
   `-dev` suffix on trunk (e.g. after `0.3.0`, trunk is `0.3.1-dev`; a
   release removes `-dev`). Update `APP_WHATS_NEW` when the change is
   user-visible (☰ menu → About), and add a bullet under [Unreleased].
2. To cut a release: remove `-dev` from `APP_VERSION`, move [Unreleased]
   to `[x.y.z] - YYYY-MM-DD` (ISO date), and start a fresh empty
   [Unreleased] section on top.
3. Bump `CACHE` in `sw.js` (e.g. `firecard-v3` for 0.3.0) so installed
   phones pick up the new shell instead of the old cache. Bump it in any
   commit that changes `sw.js` or the precached core list.
4. Commit and tag `vX.Y.Z`.

## [Unreleased] — 0.3.1-dev

### Added

- IMT manual allocation form (full person entry with specialist skills,
  opened by toggle button), per-division/per-sector comms plans carried
  in starter QRs, audit trail on the AIIMS dashboard with email-as-record,
  and a rebuilt logistics manifest (totals table + IMT/division/sector/
  truck breakdown with dietary needs per person).

### Changed

- Agency list leads with NSW RFS and ends with NSW FRNSW (all selects).

### Removed

- End-of-Shift Sec.44 Audit and +24h PII Wipe buttons (deferred to
  `todo.md`; dormant code retained for a proper redesign).

## [0.3.0] - 2026-12-15

### Added

- Operations can now set per-unit status + deploy marking, per-sector
  status, and **move trucks/strike teams between sectors, divisions or
  staging** from the AIIMS tree (Operations-local move; field copies
  update on rescan). IMT cards accept manual allocations (name/member
  number), and the audit history collapses to the latest 20 behind a
  show-all toggle.
- Separate **Strike** tab (own ST/TF entity) and **Command** tab
  (Sector/Division only), so a sector leader title can no longer clobber
  a strike team identity on the same phone.
- **Manual crew entry** on the Truck card for people without a phone
  (name/member number required; quals/BA/saw/dietary/mobile optional),
  and a roster update no longer fails when the roster is already full.
- **Build a Truck** on the Strike tab: Strike Team Leaders can build a
  truck plus its crew from scratch — it joins the strike team directly
  and also shows its `FC1` truck code to import on another phone.
  Both manual-entry sections now open from toggle buttons
  ("Add crew manually" / "Add Truck Manually") instead of always
  taking up screen space.
- `LICENSE`: PolyForm Noncommercial 1.0.0 — free to use and fork for
  noncommercial purposes, selling not permitted; repo and licence
  linked from the landing page.
- Incident creation gets an **Incident Name** and **AIIMS Level 2 / 3**
  choice; the structure auto-adds Planning / Operations / Logistics under
  Incident Control (Level 2: sectors under Operations; Level 3:
  divisions → sectors). Name/level travel in starter QRs and adopt on the
  receiving phone.
- **Sector leader titles**: a sector named `Gold` is titled
  "Gold Sector Leader", carried in the starter QR (`leaderTitle`) and
  used as the default command callsign; Division starters carry per-sector
  titles.
- **IMT allocation cards** (Incident Control, Planning, Operations,
  Logistics) in Operations: allocate by My Card pull or by scanning a
  person QR into the slot; allocated people show on the AIIMS structure
  and by name in the IAP report.
- **Audit trail** for IMT allocations: allocated / replaced / unallocated
  with from → to (name + member number), timestamp and actor; last 200
  kept, shown in Operations.
- Live weather from the free **Open-Meteo API**: current conditions and
  heat stress on open (plus Refresh), the **GPS / manual-coordinate
  location popup** on first open, and the **10:00 AM / 3:00 PM
  checkpoints** alongside current conditions.
- **True PWA**: `manifest.json`, app icons (192/512 + Apple touch),
  a real `sw.js` service worker precaching the app shell and QR
  libraries for offline use, and a browser install prompt (📲 Install
  app in the ☰ menu).
- Landing page `index.html` at the repo root, linking into the app.

### Changed

- Rebranded to **FireCard** 🔥 (no RFS branding in app, landing page or
  README); packet prefix is now `FC1:` (legacy prefix still accepted on
  import so older copies/packets keep working).
- Internal Stage A refactor (no behaviour change, single-file build kept):
  shared starter-packet builder, option lists generated from single
  constants, one person-form reader for all three person forms, and the
  two big starter functions split by job.
- Truck T-Card restyled from the one-off white "paper" theme to the
  app's dark theme (red top edge + weight disc kept as its identity);
  three-column rows stack on small phones, larger tap targets, visible
  focus outlines.
- Clear-all in the ☰ menu now **keeps My Card**; clearing My Card is a
  separate menu option.
- All demo/hardcoded people, incident, truck and weather data removed
  from the app — it starts completely empty. Test fixtures live in
  `test-data/` instead.

### Fixed

- Vocabulary: qualifications are now Trainee/FF/VF/AF/CL/GL/FO (BF renamed
  FF at the same value, FO added at the top; existing values keep their
  meaning). Specialist skills consolidate into one multi-select list
  (FAA, RFD, TFT, TFI, TFF, BAO, SFF, RAFT; legacy SWR kept, SFA/DTF/TF
  read-mapped). Resource statuses are E/R, AVL, ALC, S/D, U/S with
  `TSK` migrated to `ALC` on load/import. Comms fitted defaults to
  PSN/Fireground/UHFCB (GRN kept, unticked). Deploy Type left the Truck
  card — it is now an Operations marking per unit (field kept hidden in
  packets for compatibility).
- Service worker no longer caches Open-Meteo weather responses (they froze
  at the first fetch) and no longer overwrites the cached app with the
  landing page (cache bumped to `firecard-v2`).
- Packet signature mismatches are now rejected for truck/command/starter
  packets (person packets and first-starter bootstrap excepted).
- App download fallback blanks displayed personal data before saving.
- Deleting Ops sectors/divisions now confirms with appliance/crew counts.
- A second open tab now prompts before overwriting data changed elsewhere.
- Truck/person identity keys are agency-aware, so the same callsign or
  member number across agencies no longer collides.
- Dashboard only re-renders when visible; audit history shows the latest
  20 entries. QR libraries are inlined (no CDN first-load dependency).
- Saved My Card no longer overwritten by page defaults after a reload
  (forms hydrate from saved state).
- Command plan now stamps down on real QR imports (not just same-phone
  pulls), always reflects the current commander, and no longer overwrites
  the truck's task/location text.
- A Sector starter no longer unlocks Division Commander; Division
  starters require an Ops sector list; no invented fallback sectors.
- "Pull Starter from Ops" self-promotion hole removed — starters only
  arrive via scanned/pasted Ops packets.
- Ops imports keep the real division name and never invent phantom
  sectors ("Division HQ" / "Unassigned Sector" era is over).
- Appliance counting dedupes by callsign across direct/nested copies,
  and Ops totals include Strike/Command-held units instead of dropping
  them; importing your own container into itself is refused.
- Crew roster rendered with HTML escaping (crafted QR names/specs can no
  longer inject markup), and CDN scripts pinned with SRI hashes.
- Sector pick from the Ops sector dropdown now sticks across re-renders.

### Removed

- CAN Sitrep reminder/prompt feature.
- Safety Checklists UI (IMASAFER/H₂O/LACES/SMEAC chips) — likely to
  return in a better form; the `checks` data field still travels in
  truck packets.
- The green "OFFLINE PWA" header badge (replaced by the install/download
  options in the ☰ menu).

### Security

- Insecure-origin storage fallback (base64 `P1:`) now warns visibly on
  boot instead of silently storing unencrypted data.
- Saved state is now **encrypted at rest** (AES-GCM via WebCrypto,
  random per-device key stored separately; new storage keys
  `firecard_*`/`rfs_tcard_*_v2`, legacy plaintext key deleted on first
  load of the new build). Older v1 saved data is not migrated.
- Packet validation before save (malformed packets rejected instead of
  bricking the Command view), deep email stripping in all packet types,
  incident key adopted from starter packets, key generation button with
  a replace-warning.
- Privacy purge walks nested containers to any depth (and the truck
  crew) so deep crew PII is actually wiped.

## [0.2.0] - 2026-12-15

Commit `fa05c6f` ("day2").

### Added

- Operations Division/Sector builder with generated sections list,
  per-sector allocation QRs and Division Starter QRs.
- AIIMS structure dashboard (divisions → sectors → strike containers →
  appliances) with span-of-control and shift-end rollups.
- Operations starter gating: Sector/Division levels locked until an Ops
  starter is pulled/scanned; division/sector fields lock to Ops values.
- Pull shortcuts for same-phone testing (Pull My Card In, Pull My Truck
  In, Pull Starter from Ops, Pull Command Container In).
- Command-plan banner on the Truck card, critical-information banner
  from Operations starter packets, nested subordinate containers.
- `README.md` (flows, tabs, privacy) and the signed `test-data/` packet
  pack with generator script.

## [0.1.0] - 2026-12-14

Commit `f4cf04e` ("day1").

### Added

- Initial single-file app: My Card (Level 1), Truck T-Card (Level 2),
  combined Strike Team/Sector container (Levels 3–4) and Operations
  (Level 5) in one offline page.
- QR + SMS packet exchange (`RFS1:` format with signature), crew roster,
  shift windows and crew release with audit history, PAR checks.
- Role-based reports (IAP, logistics, Section 44 audit) and simulated
  +24h privacy purge.
