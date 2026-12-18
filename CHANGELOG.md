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
   release removes `-dev`), and set `version` in `version.json` (repo
   root) to the same value — the client's update check reads it.
   Update `APP_WHATS_NEW` when the change is user-visible (☰ menu →
   About), and add a bullet under [Unreleased].
2. To cut a release: remove `-dev` from `APP_VERSION`, move [Unreleased]
   to `[x.y.z] - YYYY-MM-DD` (ISO date), and start a fresh empty
   [Unreleased] section on top.
3. Bump `CACHE` in `sw.js` (e.g. `firecard-v3` for 0.3.0) so installed
   phones pick up the new shell instead of the old cache. Bump it in any
   commit that changes `sw.js` or the precached core list.
4. Commit and tag `vX.Y.Z`.

## [Unreleased] — 0.3.17-dev

### Changed

- Terminology: location features say GNSS/GPS instead of the GPS brand.
  Underneath is still the browser geolocation API (`getCurrentPosition`),
  whose source is the OS positioning service — GNSS satellites where
  available, otherwise Wi‑Fi/cell estimates. The Truck button is now
  "📡 GNSS / Share" (`captureGPS()` → `captureGNSS()`), captured
  coordinates are labelled "GNSS lat, lon", and the weather/location
  messages refer to device location. README and the TCard blueprint
  updated to match. No behaviour change.

## [Unreleased] — 0.3.16-dev

### Changed

- Crew-leader LACES button relabelled to its two states: "⏳ Crew
  Briefing" (not yet done) → "✅ Crew Briefed" (tapped). Strike/Command
  unit cards still display the underlying `checks.LACES` flag as LACES.
- Crew Leader Notes expanded from Fundamental Protocol 2: the IMSAFER
  self-check (illness/injury, medication, stress, alcohol/drugs,
  fatigue, expertise, review) as a crew-fitness check before committing
  crews, the priorities of operations (firefighter safety → people →
  property → environment → restore normality), and listening to /
  escalating others' concerns. Biosecurity clean-down detail and
  legislative references from FP2 were left out as out of scope for
  truck-page notes.

## [Unreleased] — 0.3.15-dev

### Changed

- Truck card weather panel renamed "Fireground Weather & Heat Stress" →
  "Situational Awareness", with crew-leader notes condensed from the
  NSW RFS Safety Alert: Situational awareness (18 Dec 2026) underneath:
  before committing crews, during operations, LACES self-check, and
  when conditions deteriorate. The panel's LACES button toggles the
  existing `truck.checks.LACES` flag — already carried in the truck
  packet and shown on Strike/Command unit cards, but previously settable
  nowhere — so a crew leader can now mark LACES checked for upward
  visibility.
- Shift Start (DTG) defaults to the nearest hour instead of truncating
  to the hour (14:48 → 15:00), for both the Truck card picker default
  and built-truck packets. Saved starts are untouched; half-hour starts
  remain settable.

### Removed

- PAR Roll Call / 1-Tap PAR Check buttons (critical-info banner, Strike
  Team, Command) and `openParModal()`. It only ever showed a QR of a
  crew-count summary — no roll-call interaction — so it read as doing
  nothing.

## [Unreleased] — 0.3.14-dev

### Changed

- Phone forms are now single-column: under the existing 35rem breakpoint
  (which follows device font-size/zoom, since sizes are rem) `.grid-2`
  stacks beside `.grid-3`, so every field — member number, name, mobile,
  dropdowns — spans the full width instead of two squeezed per row.
  Desktop/tablet two- and three-column layouts are unchanged.

### Fixed

- The weather-location popup no longer blocks first launch. It now
  appears on first Fireground Weather use (Truck card Refresh) when no
  location is saved; "Use my location" and manual coordinates work as
  before, and saved locations still load weather at boot.

## [Unreleased] — 0.3.13-dev

### Changed

- UI typography is now relative (`rem`) throughout the app and landing
  page instead of fixed `px`: text and spacing scale with the device /
  browser font-size setting (and zoom) instead of staying pinned.
  Form fields are now at least 1rem (16px), which also stops iOS Safari
  zooming the page when a field is focused; labels bumped 11px → 12px.
- Specialist qualifications are now a grid of large toggle buttons
  (min 44px tall) with the skill code prominent and the full name
  secondary, a ✓ + `aria-pressed` selected state (no longer colour-only,
  and keyboard/screen-reader operable instead of clickable `<div>`s),
  plus a plain-words summary line on My Card ("2 selected: RFD, TFT").
  Same component on the manual-crew, built-truck and manual-IMT forms.
- Light mode: the app (and landing page) now follow the phone/browser
  dark/light setting by default — dark stays the default when the phone
  reports no preference — with an override in ☰ Menu → Theme
  (Follow phone setting / Dark / Light) kept on the device. Previously
  the UI was dark-only.

## [Unreleased] — 0.3.12-dev

### Fixed

- Update banner loop: the service-worker `updatefound`/`controllerchange`
  handlers showed the "update available" banner unconditionally. Those
  events also fire on first install and right after "Refresh now"
  unregisters + re-registers the service worker, so tapping Refresh
  reloaded to the already-latest version and the banner came straight
  back (only a pull-to-refresh broke the loop). SW events now only
  trigger a real `version.json` check (and only when an older worker was
  controlling the page at boot); the banner appears only when a newer
  version is actually available. Concurrent checks are deduped so the
  SW-triggered check can't recurse into its own `reg.update()`, and the
  `?_refresh=` cache-bust param is stripped from the URL once the
  refreshed page has loaded.
- Service-worker hardening (`firecard-v5`): explicit `cache: "no-store"`
  subresource fetches now bypass the SW cache (previously the cache-first
  handler served stale copies, defeating the update scrape and the
  force-refresh reachability probe); navigations only cache successful
  responses (a cached 404 no longer poisons the offline fallback), cache
  writes are awaited so they survive SW termination, and navigations are
  stored under the canonical query-free URL; the offline fallback serves
  the cached copy of the requested document instead of the app page for
  every route; subresource matching and activation cleanup are scoped to
  this app's own `firecard-*` caches (CacheStorage is per-origin and
  GitHub Pages projects share one); install now fails without the app
  shell precached instead of activating an empty shell; precache fetches
  bypass the HTTP cache. "Refresh to latest version" likewise only
  deletes `firecard-*` caches. New `tests/sw.test.js` simulation harness.

## [Unreleased] — 0.3.11-dev

### Added

- ☰ menu "📱 Share FireCard (QR code)" shows a scannable QR of the
  home page (https://jellymun.github.io/Digital-T-Card) for passing
  the app phone-to-phone.
- Landing page (`index.html`) now leads with install instructions
  (Android Chrome + iPhone Safari Add to Home Screen) in a panel at
  the top of the page.

## [Unreleased] — 0.3.10-dev

### Removed

- ☰ menu "Download app to phone (.html)" button (and its function) —
  the Install app button / browser Add to Home Screen is the supported
  path now.

## [Unreleased] — 0.3.9-dev

### Changed

- Update checks now read a tiny tracking file, `version.json` at the
  repo root, instead of downloading the whole app page to scrape
  `APP_VERSION` (page scrape retained as fallback). `sw.js` bypasses
  its cache-first path for `version.json` so the check is never stale;
  service-worker cache bumped to `firecard-v4` for the `sw.js` change.

## [Unreleased] — 0.3.8-dev

### Changed

- Popup (☰) menu redesigned compact: capped at viewport height with
  internal scrolling (was overflowing small screens), full-width
  stacked actions, grouped Functions/About sections. The inline
  What's New list is replaced by a link to CHANGELOG.md.

### Added

- Proactive update checks: on boot (after SW registration + `update()`),
  on window focus and on becoming visible (throttled 60s), the client
  asks the service worker to check and fetches the page bypassing cache
  to compare `APP_VERSION`. A newer version shows a dismissible banner
  with a Refresh button — never an auto-reload mid-incident. The ☰
  menu's manual force-refresh remains the hard reset.

## [Unreleased] — 0.3.7-dev

### Added

- ☰ menu "Refresh to latest version" button: force-checks the service
  worker, clears CacheStorage and reloads cache-busted (saved data in
  localStorage/IndexedDB untouched). Refuses while offline or when the
  server is unreachable so it can never strand a phone with no cached
  copy. (Normal online reloads were already network-first; this covers
  already-open installed apps and stale CDN/service-worker caches.)

## [Unreleased] — 0.3.6-dev

### Fixed

- Agency and truck Category/Type dropdowns (datalist inputs didn't open
  on mobile browsers) are now real selects with an "Other…" free-text
  option; saved values (incl. custom types) hydrate back correctly.
- Qualification defaults to FF (1); level 0 renamed Trainee → Other.
- "Sawyers" stat relabelled "Chainsaw".
- Command/Strike subordinate strike-team cards now list every truck in
  the team (disc, OIC, crew, shift end), not just a summary tag.
- Operations imports are lenient: blank container callsigns are derived
  from sector/division and partial crew entries sanitised instead of
  rejecting the whole packet; sector-less single trucks file into a
  Staging sector (created on demand) instead of bouncing.
- Sector "Select" button now scrolls to/highlights the Ops division/
  sector fields so it's obvious what it did.
- My Card agency/qualification/dietary selects now re-apply after
  options are populated (previously clobbered on reload).

### Changed

- Packet compression: large non-person packets are now zlib-deflated

- Packet compression: large non-person packets are now zlib-deflated
  with pako (bundled inline, synchronous) and sent as `FC2:` — measured
  on test fixtures: truck 2,373→~860 chars (one QR), strike team
  9,377→~1,488 (one QR), sector 21,001→~2,392 (3 animated frames),
  division 22,917→~2,520 (4 frames). People/starters/small packets stay
  plain `FC1:` so older installs still take a My Card QR; `FC1:`/`RFS1:`
  packets decode forever. Test-data generator mirrors the format
  (Python zlib) and fixtures were regenerated.

## [Unreleased] — 0.3.4-dev

### Added

- Animated multi-frame QR transfer for packets ≥1800 chars (most truck,
  strike-team, sector and division exports): the sender cycles chunk
  QRs (800-char slices of the packet), the receiver's scanner
  accumulates frames in any order and reassembles, then the existing
  HMAC-verified import runs unchanged. Frames can also be pasted one by
  one. Full-packet copy-paste/SMS remains as fallback.
- Test QR sheet (`test-data.html`, linked from the landing page): every
  signed test packet in the app's own interface (same header, bottom
  tabs, panels and QR modal). Only the selected row's QR is ever shown —
  tap Show QR and that one code opens in the modal — so testing needs
  no cut-and-paste and the camera can't grab the wrong code.
  Strike/sector/division packets exceed one QR and cycle as animated
  multi-frame QR in the modal. Includes 20 standalone people packets
  (`test-data/people/`, member 900053+) for roster/IMT scan tests.
  Generated by `test-data/generate_test_data.py` from
  `test-data/test-data.template.html`.
- Landing page restyled as an official field document (Form FC-01):
  paper plates on ink, mono technical labelling, hazard-strip accents.
  The app itself (`OM_TCard.html`) is unchanged by this.
- Command and Operations tabs are hidden by default (firefighter view:
  My Card, Truck, Strike) and can be enabled persistently from the ☰
  menu. Disabling the tab you're on bounces back to My Card. Saved data
  is never touched by hiding a tab.
- Undo button after deleting a division or sector in Operations
  (single-level, in-memory).
- Agency and truck type are pick-or-type fields (datalist suggestions +
  free text): agencies gain NSW Police, NSW Ambulance, Media and
  Essential Services; truck categories cover the full CAT 1–19 set
  (incl. Pumper, Personnel Carrier, Bulk Water, Command, Comms, Grader,
  Helicopter, Fixed Wing). Values are normalised (whitespace collapsed,
  known CAT codes snapped to canonical form) so dedupe keys stay stable.
- Truck disc letter now derives from the truck type (H/M/L/MU/CAT 10/11,
  PC, BW, C, 19, D, G, HELI…) with colour as decoration only — never the
  sole cue. No AWD/4x2 slash distinction.
- AIIMS dashboard glance: sector and division headers show unit-type
  counts and total Pax; Ops sector rows show Pax; unit rows show a mini
  disc + friendly type label (reports use friendly labels too).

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
