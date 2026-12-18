# FireCard browser QA checklist

Adapted from the validation-loop idea in OpenAI's `build-web-apps`
`frontend-testing-debugging` skill (target flow → rendered checks →
interaction proof → evidence report), rewritten for this repo: a
single-file static PWA with no `package.json`, no dev server build, and
no framework overlay to check for.

## Setup

```powershell
python -m http.server 8765 --bind 127.0.0.1   # repo root, background
node tests/app.test.js                        # logic harness (DOM stubs)
node tests/packets.test.js                    # signed fixture packets
node tests/sw.test.js                         # service-worker simulation (fake caches/fetch)
```

Browser pass: Playwright MCP (`browser_navigate`, `browser_resize`,
`browser_evaluate`, `browser_take_screenshot`, `browser_snapshot`,
`browser_console_messages`) against `http://127.0.0.1:8765/OM_TCard.html`.
Screenshots go to the tool output dir / temp — never commit them.

## Target flow (state one sentence before testing)

> App loads → first screen renders → the control under test changes
> real UI state (and the change is readable back from the DOM).

## Checks (all must pass before claiming a UI change works)

1. **Page identity** — URL and `<title>` match the served app.
2. **Not blank** — first meaningful screen (My Card) renders with real
   controls; no error overlay, no console-spawned empty shell.
3. **Console health** — no `error`/`warning` console messages, or each
   one explained (e.g. service-worker registration on `file://`).
4. **Screenshots** — desktop (~1280×800) and one phone viewport
   (~390×844): first viewport, popup menu open, and any changed surface.
   Check for clipping, overlap, horizontal scroll, unreadable text,
   layout shift, and elements taller than the viewport.
5. **Interaction proof** — exercise at least one real flow end-to-end
   and read the resulting state back from the DOM (not just "clicked"):
   - My Card: qualification defaults to FF (1); agency Other… free text
     saves and re-hydrates.
   - Truck: Category/Type Other… free text drives the type disc.
   - ☰ menu: fits the phone viewport (measure box vs `innerHeight`);
     Clear-all is *not* clicked in browser QA (destructive-ish, covered
     by the logic harness).
   - Command/Operations toggles appear/disappear in the bottom nav.
   - Ops: sector Select highlights the Division/Sector fields.
6. **Offline spot-check** (when touching `sw.js`/update code): reload
   with the server stopped — app must still open from cache; then
   restart the server and confirm the update banner/version check.

## Report format

- **Summary** — change + pass/fail.
- **Environment** — URL, viewports, Playwright-MCP path used.
- **Checks** — pass/fail per item above, with the measured values.
- **Interaction loop** — exact path tested and observed state change.
- **Evidence** — screenshots together at the end, one per line.
- **Remaining risk** — what this pass cannot prove (see below).

## Known limits of this pass

- Camera QR scanning (animated frames, glare) needs two physical
  devices — logic is covered by `tests/app.test.js`, optics are not.
- iOS Safari quirks (install prompt, datalist-era behaviours) can't be
  reproduced in Chromium; selects-with-Other are used instead of
  datalists partly for this reason.
- `file://` downloaded-copy behaviour differs (no service worker);
  test that path by opening the file directly when relevant.
