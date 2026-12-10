# Queensland layers for God's Eye View — install

Researched and compiled by Jason D. Pattison

Version 0.3.0-beta.1 — 10 December 2026. Four layers: DJI FlySafe no-fly zones, drawn as zone overlays, OpenAIP airspace & airfields behind a disclosure gate (disabled by default), Queensland floodplain (QFAO) flood zones, and state border outlines on state click. 0.3.0-beta.1 is the pack's fifth pre-release (0.1.0-beta.1 DJI markers, 0.1.0-beta.2 DJI polygons, 0.1.0-beta.3 OpenAIP added, 0.2.0-beta.1 QFAO flood added, 0.3.0-beta.1 state borders plus the disclaimer-every-open and all-off-at-load fix round); version 1.0.0 is the whole set, finished, and comes only when all layer types are finished. See "Versioning" in the pack README for the full SemVer mapping. A
shareable add-on pack for
[Bilawal Sidhu's God's Eye View](https://github.com/bilawalsidhu/gods-eye-view)
(MIT, v0.4.0). One pack, one window, one toggle per layer — plus one toggle per colour / height band under each layer row (8 Dec 2026). It is **not**
God's Eye View itself — you install the globe first, then drop this pack
in beside it.

## What is in it

| Layer | Status, 10 Dec 2026 |
| --- | --- |
| DJI FlySafe no-fly zones, Australia-wide | Built and tested. Dated snapshot, **1,225 zones, 8 Dec 2026** (715 Warning, 510 Enhanced Warning). Zones are drawn as filled polygons in DJI's own colours (Warning #FFCC00, Enhanced Warning #EE8815). Regenerate with `node fetch-dji-snapshot.mjs` when the zones need refreshing. |
| OpenAIP airspace & airfields, Australia-wide | Built and tested. Dated snapshot, **1,911 airspaces and 1,772 airfields, 8 Dec 2026** (CC BY-NC 4.0). Airspace polygons are coloured by lower-limit altitude band; airfields are markers, including 47 heliports. **Disabled by default**: flipping its toggle brings up a disclosure the user must agree to before the layer can show anything. Enabling it for real use still needs Jace's say-so. Regenerate with `node fetch-openaip-snapshot.mjs`. |
| Queensland floodplain (QFAO) flood zones, statewide | Built and tested. Dated snapshot, **118 sub-basins, 9 Dec 2026** (CC BY 4.0). Translucent blue polygons, with the flood warning carried in full beside the layer: a broad estimate, not a survey — no depth, frequency or likelihood, not for specific parcels. **One layer at a time**: switching it on switches DJI and OpenAIP off. Regenerate with `node fetch-qfao-snapshot.mjs`. |
| State border outlines | Built and tested. Natural Earth Admin 1 – States, Provinces (10m), public domain, frozen 9 Dec 2026. Not a layer: no toggle, no status line — opening a state folder draws its outline, closing it hides it. Regenerate with `node fetch-states-snapshot.mjs`. |
| Queensland layers window | **QLD Layers** button (bottom-left). Disclaimer first on every open, before the layers can be used; accepting it is kept in memory only and never stored. Every layer loads OFF, fresh and stored state alike — nothing auto-loads. Each layer has its own on/off switch, its per-colour toggles visible directly under its row, and its own collapsed Options. |

Energex power outages are **not** in this release: the feed is down
(Energex answers HTTP 403, Cloudflare, and the browser reports a CORS
block, verified 8 Dec 2026). A proof of concept should not ship a layer
that only says "Feed unavailable". Energex returns only when its feed
is fixed.

What comes next, one layer at a time, easiest first: BOM radar / storms, QFES fires, air quality &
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
   (bottom-left), read and accept the disclaimer — it is shown first on every open, and its acceptance is never stored. All layers load OFF: switch on the one you want. The OpenAIP layer is off by default: flipping its toggle brings up its disclosure, and
   the layer only shows after you agree to it. If you dismiss the
   disclosure without agreeing, the toggle goes back off and nothing
   is shown.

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

133/133 tests pass on the release build (DJI 29, state 24 including
3 disclaimer-text tests, 4 OpenAIP disclosure tests and 3 flood single-overlay/state tests, OpenAIP 57, personal-overlays 2, QFAO 13, states 8). The globe should answer 200 at
`http://localhost:4173`, and the pack module at
`/addons/queensland-layers/index.mjs`.

## Disclaimer — please read this first

The layers in this window show information from public feeds — DJI FlySafe drone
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

In plain language: the layers cover Australia — Australia-wide layers, plus Queensland-specific layers. They use free public data only — no API keys, no accounts, and no locked or paywalled feeds. The data is bundled with the pack or read from public sources anyone can check, and nothing here asks you to sign in.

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
- OpenAIP airspace & airfields — OpenAIP (`https://www.openaip.net`),
  free scheduled data exports, licensed CC BY-NC 4.0
  (`https://creativecommons.org/licenses/by-nc/4.0/`), attribution
  required, non-commercial. Shown for information only: community
  data, not authoritative CASA or Airservices data — check the
  official AIP, ERSA and NOTAMs before flying.
- Queensland floodplain (QFAO) — Queensland Government, ArcGIS REST
  FeatureServer layer 15, CC BY 4.0, shipped as a dated snapshot
  (9 Dec 2026). A broad estimate, not a survey: no depth, frequency
  or likelihood, not for specific parcels.
- State borders — Natural Earth Admin 1 – States, Provinces (10m),
  public domain, frozen 9 Dec 2026.
- This pack's own code — MIT, see `LICENSE`. Copyright (c) 2026
  Jason D. Pattison.

## Removing it

Delete `addons/queensland-layers/` and the hook block in `src/main.js`
(and `'addons'` from `scripts/run-unit-tests.mjs` if no other add-on
tests exist). The app starts exactly as before.

## Known limits (10 Dec 2026)

- DJI snapshot goes stale — regenerate it; no schedule is set.
- OpenAIP snapshot goes stale — regenerate it; no schedule is set.
  It is community data, not authoritative, and it does not show
  temporary restrictions (NOTAMs are not in the exports).
- QFAO flood snapshot goes stale — regenerate it; no schedule is set.
  It is a broad estimate, not a survey: no depth, frequency or
  likelihood, and not for specific parcels.
- The OpenAIP layer is disabled by default and disclosure-gated;
  enabling it for real use still needs Jace's say-so.
- The disclaimer gates the window on every open, and every layer loads
  OFF, so nothing draws before the disclaimer is accepted. (The OpenAIP layer is different again: its own
  disclosure gate stops its data from loading at all until agreed to.)
- The app's own left sidebar overlaps the window's left edge (upstream
  layout, not the pack's).
- Zones render as filled polygons from DJI's own sub-area shapes
  (2,690 polygon rings, 100 circles). No height variation is drawn:
  every sub-area's height is 0 in DJI's Australian data, so there is
  nothing to draw — the CASA approach-surface rule is recorded in the
  README, not drawn.
