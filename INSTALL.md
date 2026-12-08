# Queensland layers for God's Eye View — install

Researched and compiled by Jason D. Pattison

Version 1.0.0 — 8 December 2026. Proof of concept: DJI only. A
shareable add-on pack for
[Bilawal Sidhu's God's Eye View](https://github.com/bilawalsidhu/gods-eye-view)
(MIT, v0.4.0). One pack, one window, one toggle per layer. It is **not**
God's Eye View itself — you install the globe first, then drop this pack
in beside it.

## What is in it

| Layer | Status, 8 Dec 2026 |
| --- | --- |
| DJI FlySafe no-fly zones, Australia-wide | Built and tested. Dated snapshot, **1,225 zones, 8 Dec 2026** (715 Warning, 510 Enhanced Warning). Regenerate with `node fetch-dji-snapshot.mjs` when the zones need refreshing. |
| Queensland layers window | **QLD Layers** button (bottom-left). Disclaimer first, before the layer can be used; accepting it is remembered. The layer has its own on/off switch and its own collapsed Options. Switches are remembered between sessions. |

Energex power outages are **not** in this release: the feed is down
(Energex answers HTTP 403, Cloudflare, and the browser reports a CORS
block, verified 8 Dec 2026). A proof of concept should not ship a layer
that only says "Feed unavailable". Energex returns only when its feed
is fixed.

What comes next, one layer at a time, easiest first: flood zones
(statewide QFAO), BOM radar / storms, QFES fires, air quality &
smoke, river heights & flood warnings, Queensland Traffic, rail GTFS,
Ergon power outages, SEQ Water (daily only), flood zones (detailed
council studies). See the pack README, "What comes next".

## You need

- God's Eye View installed and running (clone
  https://github.com/bilawalsidhu/gods-eye-view, `npm ci`, `npm run dev`
  or your usual start — port 4173). The pack was tested against v0.4.0.
- Node.js (the pack's tests run with `node --test`; Node 26 was used here — the directory form of that command needs Node 26, so the glob form is given below).
- Nothing else. No keys, no accounts, no sign-ups. The pack uses only
  public feeds, and the DJI data ships as a dated snapshot.

## Install (manual, 2 minutes)

1. Stop the God's Eye View server.
2. Copy the `queensland-layers` folder into the globe's `addons/` folder,
   so you have `<gods-eye-view>/addons/queensland-layers/`.
3. In `src/main.js`, add one guarded dynamic import after the app starts
   (a missing pack can never break startup):
   ```js
   .then(() => {
     return import('../addons/queensland-layers/index.mjs')
       .then((pack) => pack.installQueenslandLayers())
       .catch(() => {});
   })
   ```
   The exact place is shown in the pack README, "How it plugs in".
4. Optional, for tests: in `scripts/run-unit-tests.mjs`, add `'addons'`
   to `UNIT_TEST_ROOTS` so the pack's tests run with `npm test`.
5. Start the server, open `http://localhost:4173`, click **QLD Layers**
   (bottom-left), read and accept the disclaimer. The layer is on by
   default; switch it off if you do not want it.

Or run the script instead: `install-queensland-layers.ps1 -GodsEyeViewPath
C:\path\to\gods-eye-view` (Windows, PowerShell, no admin). It copies the
folder, and then runs the pack tests. It does **not** edit `src/main.js`
itself — it prints the one hook block for you to add after the app starts,
because the hook belongs inside the startup chain, not at the end of the
file. Read it before you run it — it is short, and it prints everything
it does.

## Check it worked

From the globe's folder:

```
node --test addons/queensland-layers/*.test.mjs
```

28/28 tests pass on the release build (DJI 17, state 11 including
3 disclaimer tests). The globe should answer 200 at
`http://localhost:4173`, and the pack module at
`/addons/queensland-layers/index.mjs`.

## Disclaimer — please read this first

The layer shows information from a public feed — DJI FlySafe drone
zones, and any layers added later. That information is provided
as-is, for general information only. It is not official advice, and
it may be out of date, incomplete or wrong.

Before you rely on anything shown here, check the official source:
DJI FlySafe and CASA for drone zones, the Bureau of Meteorology for
weather, and the relevant authority for anything else. That matters
most before flying a drone — a zone shown here may have changed, and
one not shown here may exist.

We accept no liability for reliance on this information, or for any loss
or damage that follows from using it. If you are unsure, check the
official source or ask the authority responsible.

This is not legal advice, and the wording has not been checked by a
lawyer. The full disclaimer is in the pack README and in the QLD Layers
window itself.

## Sources and licences

- God's Eye View — Bilawal Sidhu, MIT, https://github.com/bilawalsidhu/gods-eye-view
  (not included in this pack; install it separately).
- DJI FlySafe GEO zones — DJI's own data, via its undocumented endpoint
  `https://www-api.dji.com/api/geo/areas`, shipped as a dated snapshot.
  DJI states no licence for this data. Shown for information only: DJI
  FlySafe is a safety layer, not the binding airspace — CASA publishes
  the rules that bind a pilot.
- This pack's own code — MIT, see `LICENSE`. Copyright (c) 2026
  Jason D. Pattison.

## Removing it

Delete `addons/queensland-layers/` and the hook block in `src/main.js`
(and `'addons'` from `scripts/run-unit-tests.mjs` if no other add-on
tests exist). The app starts exactly as before.

## Known limits (8 Dec 2026)

- DJI snapshot goes stale — regenerate it; no schedule is set.
- The disclaimer gates the window, not the data: the layer is on by
  default, so on a first visit the DJI markers are already on the globe
  behind the disclaimer.
- The app's own left sidebar overlaps the window's left edge (upstream
  layout, not the pack's).
- Zones render as markers at zone centres, not as polygons. Polygons are
  a later variable, not a missing feed.
