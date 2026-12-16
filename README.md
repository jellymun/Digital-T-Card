# FireCard

FireCard is an offline-first digital replacement for paper fireground T-Cards. One web page
(`OM_TCard.html`), no install and no build step — open it in a browser.
Everything is saved on the device (encrypted, see below) and moves between
phones as QR codes or copy-paste SMS packets, so it keeps working with no
reception. First load needs internet once (QR libraries); weather needs
internet + location whenever it runs. Hosted at a repo root (e.g. GitHub
Pages), `index.html` is the landing page — its button opens the app.

> **Step one is always build `My Card`.** Every flow below — top-down or
> bottom-up — starts from the person, because the truck roster, strike team,
> command and audit trail all build on the people in it.

## The five tabs

My Card, Truck and Strike always show. Command and Operations are hidden
by default (firefighter view) — enable them any time from the ☰ menu
(Functions); the choice is saved on the device and hiding a tab never
deletes its data.

| Tab | Who uses it | What it holds |
|---|---|---|
| **My Card** | Everyone, first | Your permanent personal card: member number, name, brigade, agency, qualifications, licences, BA/saw/specialist skills, dietary, mobile, emergency contact, medical alert. Never expires with a shift. |
| **Truck** | Truck OIC / driver | The appliance T-Card (classic layout): callsign, category, weight class, cab/crew roster, shift window, safety checks data, location, live weather. One active crew at a time; relief crew replace them at shift end. |
| **Strike** | Strike Team / Task Force Leader | One ST/TF container: its own callsign, radio, claimed parent division/sector, attached trucks. Open to anyone — no starter needed. |
| **Command** | Sector Leader / Division Commander | The Sector/Division container: locked by an Operations starter (see top-down flow), attached strike teams and direct trucks, exported upward. |
| **Operations** | Ops / Staging officer | Build the incident (ID, name, AIIMS level, key), divisions and sectors, issue starter QRs, receive returns, AIIMS structure tree, IMT allocations + audit history, redacted reports. |

The **AIIMS Structure** button inside Operations shows the full org tree:
Incident Control → Planning / Operations / Logistics, then (Level 2)
sectors, or (Level 3) divisions → sectors → strike teams → trucks.

## Bottom-up flow (field → up)

Use this when you're already at the appliance and working up the chain.

1. **My Card** — fill in and save your card once. It is your permanent
   personal settings on this device.
2. **Truck** — `⬇️ Pull My Card In` puts you on the roster (first person
   becomes OIC) — no need to scan your own phone's QR code. Scan other
   crew members' My Card QR codes the same way (`📷 Scan Crew QR`).
   Fill in the truck details, shift start + hours, then **Release Crew**
   at shift end (archives hours for audit, resets the roster for relief).
3. **Strike** — set the strike team callsign/radio, then `Pull My Truck In`
   (same phone) or scan truck QRs. Export Upward when the team is formed.
4. **Command** — `Pull Strike Team In` (same phone) or scan the strike
   team's QR. Sector/Division levels need an Ops starter first (below).
5. **Operations** — scan/paste the Command export in. Trucks, crews,
   hours and skills roll up into the AIIMS tree and reports.

Every hop works two ways: scan the QR code phone-to-phone, or copy the
`FC1:…` packet text and paste it into the receiving phone's scanner
(the large-manifest fallback — big exports show text instead of a QR).
Re-scanning the same callsign updates it in place; nothing duplicates.

## Top-down flow (Operations → down)

Use this when Operations is setting up the incident and issuing the plan.

1. **Operations — create the incident.** Enter Incident ID, **Incident
   Name**, and choose **AIIMS Level 2 or 3**. That auto-adds the IMT
   sections (Planning, Operations, Logistics) under Incident Control:
   - **Level 2:** Operations → Sectors → strike teams/trucks.
   - **Level 3:** Operations → Divisions → Sectors → strike teams/trucks.
   Tap **🎲 Generate new key** for the Incident Key (HMAC) — one random
   key per incident, generated before any starter is issued. Don't change
   it mid-incident unless you re-issue starters to everyone.
2. **Build the structure.** Type a Division (Level 3) and/or Sector and
   tap **Create / Generate Section**; add more sectors per division with
   **+ Sector**. A sector named `Gold` is titled **Gold Sector Leader**
   everywhere (its leader title).
3. **Issue starters.** Each sector row has a **QR** button (Sector
   Allocation); each division has a **Div Starter QR**. The starter
   carries incident ID/name, AIIMS level, division/sector (and the sector
   leader title), comms plan, critical info if ticked, and the incident
   key. Level 2 issues direct-sector starters only — there is no Division
   starter at Level 2. Level 3 sector starters need a division picked.
4. **Field scans the starter at Command.** The phone adopts the incident
   name/level, key, comms and structure; Sector unlocks with that one
   sector locked in (callsign defaults to its leader title if blank),
   Division unlocks showing its fixed Ops sector list (read-only — a
   Division Commander commands all of them). The command plan
   (incident/division/sector/comms) stamps down onto attached strike
   teams and trucks automatically.
5. **Work bottom-up from there** (previous section) — returns flow back
   to Operations by QR/paste, and imports file themselves under the
   correct division/sector. Sectors are never invented during import:
   a packet with no sector is refused with an alert, not filed under a
   fake heading.

## Incident Management Team (IMT) cards + audit trail

In Operations, the **Incident Management Team** panel has one card per
section — Incident Control, Planning, Operations, Logistics:

- **Allocate Me** — puts your My Card into that slot.
- **Scan Person** — scan someone else's My Card QR into the slot.
- **Clear** — unallocates (with confirmation).

Allocated people appear on their AIIMS structure nodes (IC on the root,
Planning/Logistics/Operations on their section nodes) and by name in the
IAP report. Every allocate / replace / clear is written to the
**Allocation History** under the cards: section, action, from → to
(name + member number), timestamp, and which My Card made the change.
Re-allocating the same person adds no entry. Keeps the last 200 changes.

## Weather & location

On first open (no saved coordinates) a location popup asks to use GPS,
enter coordinates manually, or **Skip for now** (remembered; no nagging).
Saved coordinates skip the popup and weather loads automatically.

The Truck tab's weather panel shows **current conditions** (temperature,
feels-like, humidity, condition, wind/gusts), a **heat-stress** rating
with rehab advice, and the **10:00 AM** and **3:00 PM checkpoints** for
today — from the free Open-Meteo API (no key). It needs GPS coordinates
(Truck card `📶 GPS / Share` button saves them) and internet; offline it
honestly shows "unavailable". ↻ Refresh re-fetches.

## Data, privacy and clearing

- **Encrypted at rest:** saved state is AES-GCM encrypted (WebCrypto)
  with a random device key held separately on the device. A copied
  state blob alone can't be read; anyone with the unlocked device and
  both entries can. If the key entry is lost, saved data is
  unrecoverable by design. (Non-secure contexts without WebCrypto fall
  back to a marked encoding so the app still runs.)
- **☰ menu (top right):**
  - **📥 Download app to phone (.html)** — saves a standalone copy of
    the app file. Your saved data is not in the file.
  - **🧹 Clear all local data (keeps My Card)** — wipes Truck, Strike,
    Command, Operations and audit history; My Card survives.
  - **👤 Clear My Card only** — wipes only the personal card.
- **Privacy purge:** Operations → "Simulate +24h PII Wipe" overwrites
  non-OIC crew names/mobiles/IDs/notes at any level of nesting, keeps
  OIC contacts and aggregate hours.
- **Reports:** IAP org/comms chart (redacted), Logistics catering sheet
  (counts only, no names), Section 44 end-of-shift audit.
- Packets never carry email addresses (stripped at any depth);
  signature checks catch corruption — the 4-character signature is a
  checksum for mistakes, not strong protection against forgery.

## Same-phone testing shortcuts

On one phone you can test the whole chain without a second device:
Pull My Card In (Truck) → Pull My Truck In (Strike) → Pull Strike Team In
(Command) → Pull Command Container In (Operations), or paste packets into
each tab's scanner. These shortcuts share one device's state; real
multi-phone use is scan/paste between devices.

Ready-made signed test packets (6× CAT1 plus a mix of other units,
strike teams, a sector and a division — all fake "Test…" people) live in
[`test-data/`](test-data/START-HERE.txt). Paste a starter first, then
follow the scenarios there. Regenerate anytime with
`python test-data/generate_test_data.py`.

[`test-data.html`](test-data.html) (linked from the landing page) is the
same pack as a QR scan sheet in the app's own interface (same header,
bottom tabs and QR modal): open it on a screen, tap **Show QR** on one
row — only that packet's code is ever on screen — and scan it with the
phone instead of cut-and-paste. Packets too large for one QR
(strike teams, sector, division) show copy-paste text in the modal,
like the app. It also carries 20 standalone people packets
(`test-data/people/`, member 900053+) for roster/IMT scan tests.
Generated by `generate_test_data.py` from
`test-data/test-data.template.html` — edit the template, not the page.

## Known limits (for now)

- No accounts, server or cloud sync — data lives on each phone and moves
  by QR/SMS paste only.
- Packets are compressed (pako zlib, bundled inline): large non-person
  packets go out as `FC2:` deflated packets — a full truck is ~860 chars
  (one QR), a strike team ~1,500 (one QR), a sector ~2,400 (3 animated
  frames), a division ~2,500 (4 frames). People/starters stay plain
  `FC1:` so older app copies can still take them; `FC1:`/`RFS1:` packets
  decode forever. Animated multi-frame QR (≥1,800 chars) cycles 800-char
  chunks and the receiver accumulates frames until the packet
  reassembles (HMAC then verifies as usual); frames can also be pasted
  individually, and full-packet copy-paste remains as fallback. Note an
  older app copy cannot read `FC2:` packets — update it first.
- Safety checklists (IMASAFER/LACES/SMEAC chips) were removed from the UI
  for now — the `checks` data still travels in truck packets, ready for
  a better design.
- Audit trail covers IMT allocations only; crew rescans and container
  re-imports update silently.
- Weather needs internet + location; there is no offline forecast.

## Installing as a PWA

Hosted over HTTPS (or on `localhost`), FireCard is installable:

- `manifest.json` + icons in `icons/` make it installable
  ("Add to Home Screen" / the **📲 Install app** button in the ☰ menu
  when the browser offers it; iPhone/iPad use Safari's Share → Add to
  Home Screen).
- `sw.js` (service worker) precaches the app shell and the QR libraries
  on first load, so the installed app opens and works **offline**
  afterwards. Weather still needs internet + GPS when it runs.
- Opening the file directly (`file://…`) still works as a normal web
  page, but service workers — and therefore install/offline caching —
  only run on http(s) origins, never from `file://`.
- **Updating:** page loads are network-first when online (fresh HTML,
  then re-cached), so reopening the app normally picks up a new deploy.
  The client also checks quickly on boot and whenever it returns to the
  foreground (service-worker `update()` + a cache-bypassing fetch of
  the tiny `version.json` tracking file at the repo root — its
  `version` must match `APP_VERSION` in `OM_TCard.html` on every bump;
  the page's `APP_VERSION` is scraped as fallback — throttled to once
  a minute) and shows a
  dismissible "update available" banner — it never auto-reloads
  mid-incident. ☰ → **🔄 Refresh to latest version** force-checks,
  clears caches and reloads cache-busted; saved data is kept, and it
  refuses while offline/unreachable. Downloaded standalone `.html`
  copies cannot self-update — re-download them.

## License

Copyright © 2026 jellymun. FireCard is free to **use, fork and modify
for noncommercial purposes** — including use by charities, educational
and public-safety/government organisations — under the
[PolyForm Noncommercial License 1.0.0](LICENSE). **Selling it (or
selling modified versions / access to it) is not permitted.** Forks
must keep the licence terms and the Required Notice from `LICENSE`.
Provided as-is, without warranty. See [`LICENSE`](LICENSE) for the
full terms.

Source: <https://github.com/jellymun/Digital-T-Card>

## Files

| File | Purpose |
|---|---|
| `index.html` | Landing page (repo root) — button opens the app |
| `manifest.json` | PWA manifest (name, icons, standalone display) |
| `sw.js` | Service worker — precaches app shell + QR libraries for offline use |
| `icons/` | App icons (192 / 512 / Apple touch 180) |
| `OM_TCard.html` | The whole app (single file, offline-capable after first load) |
| `CHANGELOG.md` | Version history and release steps (app shows `APP_VERSION` in ☰ → About) |
| `LICENSE` | PolyForm Noncommercial License 1.0.0 (use/fork free, no selling) |
| `Digital TCard.md` | Original technical/operational blueprint (v1 core + v2 roadmap) |
| `test-data/` | Signed test packets + generator + how-to (`START-HERE.txt`) |
| `README.md` | This file |
