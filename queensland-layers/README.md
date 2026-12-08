# Queensland layers — a shareable add-on pack for God's Eye View

One pack, one window, one toggle per layer. Built in Brisbane in December 2026, so another Queenslander can take the pack without
taking the builder's whole setup.

**Version 1.0.0 — 8 December 2026. Proof of concept: DJI only.** This
release ships one layer, DJI FlySafe no-fly zones, so the pack can be
proved on its own before anything else is layered on. The Energex power
outages layer from the earlier two-layer build is **not** in this
release: its feed is down (Energex answers HTTP 403, Cloudflare, and
the browser reports a CORS block), and a proof of concept should not
ship a layer that only says "Feed unavailable". Energex returns only
when its feed is fixed — see "What comes next" below.

## What it adds

- **DJI FlySafe no-fly zones** (8 Dec 2026) — DJI GEO zones across
  **Australia**, plotted on the globe as markers at each zone's centre.
  The layer lives in the Queensland pack, but its zones cover the whole
  country — it is static information, so there was no reason to stop at
  the border. Each marker names the zone and its DJI level (Warning,
  Enhanced Warning, and so on); the detail lines carry the zone type,
  the radius, the DJI zone id, and the plain warning that DJI FlySafe
  is a safety layer, not the binding airspace — CASA publishes the
  rules that bind a pilot.
- **Queensland layers window** — opened from the **QLD Layers** button
  (bottom-left). The first time it opens, a disclaimer is shown before
  the layer can be used (see "Disclaimer" below); accepting it is
  remembered, and it can be re-read from the **Disclaimer** link in
  the window header. The layer has its own on/off switch, and its row
  has an **Options** button that expands that layer's own variables
  (collapsed by default). A layer's variables belong to that layer
  only — there are no global settings. Switches and variables are
  remembered between sessions (localStorage, key `gev:qld-layers:v1`).

DJI variables:

| Variable | Default | What it does |
| --- | --- | --- |
| Show Warning Zones (level 0) | on | Hides the yellow warning zones when off. |
| Show Enhanced Warning Zones (level 3) | on | Hides the orange enhanced-warning zones when off. |
| Show Authorisation / Restricted Zones (levels 1, 2, 4, 8, 9) | on | Hides the authorisation / restricted zones when off. |
| Only show zones with a radius of at least | Any | Filters markers by zone size (`Any` / `1 km+` / `5 km+`). |
| Auto-refresh every 15 minutes | on | Off means the layer only refreshes when you press **Refresh now**. |

Zone-area polygons are in DJI's data (as sub-area rings) but not drawn
— the overlay draws markers, not polygons. That is a later variable,
not a missing feed.

## Disclaimer

The first thing the Queensland layers window shows is this
disclaimer, in full, before the layer row can be used. Accepting it
is remembered in localStorage (key `gev:qld-layers:disclaimer-v1`),
so it only appears on the first visit — or again from the
**Disclaimer** link in the window header. The exact text, also
stored as `QLD_DISCLAIMER_TEXT` in `layers-state.mjs`:

> Please read this before using the Queensland layers.
>
> The layers in this window show information from public feeds —
> DJI FlySafe drone zones, and any layers added later. That information
> is provided as-is, for general information only. It is not official
> advice, and it may be out of date, incomplete or wrong.
>
> Before you rely on anything shown here, check the official source:
> DJI FlySafe and CASA for drone zones, the Bureau of Meteorology for
> weather, and the relevant authority for anything else. That matters
> most before flying a drone — a zone shown here may have changed, and
> one not shown here may exist.
>
> We accept no liability for reliance on this information, or for any
> loss or damage that follows from using it. If you are unsure, check
> the official source or ask the authority responsible.

The disclaimer gates the window and its toggles only — it does not
stop a layer that is already switched on from loading its data. The
layer itself still says "Feed unavailable" rather than inventing data
when a source cannot be reached.

This disclaimer is not legal advice, and the wording has not been
checked by a lawyer.

## The DJI feed

DJI publishes no documented FlySafe API and no downloadable zone
file, but the data behind its FlySafe geo map is served by an
undocumented endpoint that answers server-side with no key:

- `https://www-api.dji.com/api/geo/areas` (drone `spark`, all levels,
  country `AU`, per-centre search radius 150 km)
- Map: `https://www.dji.com/flysafe/geo-map`

**Why the layer ships a snapshot:** the endpoint's CORS header only
allows `https://store.dji.com`, so a browser on the globe cannot read
it directly. `fetch-dji-snapshot.mjs` pulls it once (289 query centres
across Australia, deduplicated by DJI area id, clipped to an
Australia bounding box, lon 112.5–154, lat −44 to −10) and writes
`dji-snapshot.json` beside it. The layer re-reads that bundled file,
and its status line always carries the snapshot date. Regenerate
with `node fetch-dji-snapshot.mjs` from the pack folder whenever the
zones need refreshing — no key, no account, stdlib only. Centres run
in batches of 8 with one retry each: 289 fired at once timed most of
them out, so the script no longer does that.

Snapshot of 8 Dec 2026: **1,225 zones** — 715 Warning (level 0),
510 Enhanced Warning (level 3). No Authorisation, Restricted or
Regulatory Restricted zones were returned for Australia by the API
that day; the layer still handles levels 1, 2, 4, 5–9 if they appear
in a later snapshot. 9 zones were dropped as outside Australia, and
all 289 centres answered (0 failed). 1,167 of the 1,225 are airports
(type 10), 57 are Special Zones (type 1, mostly correctional
centres), and 1 is Acacia Prison (type 35). DJI's data holds each
zone as one top-level area, with sub-areas inside it (approach
paths and the like) — the snapshot counts top-level areas only, so
its 1,225 is not the same counting as another app's figure for DJI
zones in Australia; the count recorded here is what DJI's own API
returned for the stated query on the stated date.

DJI states no licence for this data. It is shown for information
only, and every marker says so: DJI FlySafe zones are a safety layer,
not the binding airspace.

**Is there a DJI push file with coordinates to import? No — not for
Australia.** DJI's FlySafe database is a binary package pushed to the
aircraft by DJI Fly; the only manual import DJI supports is ED-269
JSON, EU C-class drones only, and CASA publishes no equivalent file.
That is why the layer uses DJI's own GEO data from the API above —
the same data the drone's database holds — shipped as the dated
snapshot.

## How it plugs in

The pack lives in one folder, `addons/queensland-layers/`, and touches
the core app in exactly two places:

1. `src/main.js` — one dynamic import after the app starts, guarded so
   a missing pack can never break startup:
   ```js
   .then(() => {
     return import('../addons/queensland-layers/index.mjs')
       .then((pack) => pack.installQueenslandLayers())
       .catch(() => {});
   })
   ```
2. `scripts/run-unit-tests.mjs` — `'addons'` added to
   `UNIT_TEST_ROOTS` so the pack's tests run with `npm test` (the
   runner's coverage test fails on any `*.test.mjs` outside its roots).

Everything else the pack needs it imports read-only from the app:
the overlay host (`src/app/layers/overlayHost.js`, the seam for
drawing markers) and `fromDegrees` (`src/geo/ellipsoid.js`, for
marker positions). It never enters the core layer catalog, layer
state, or share links, and it never writes into the repo root.

## Files

| File | What it is |
| --- | --- |
| `index.mjs` | Install/uninstall, the layer registry, the DJI controller. |
| `dji.mjs` | Snapshot URL, DJI level/type tables, parsing, overlay entries, the read. |
| `dji.test.mjs` | Parsing, entry building and read errors, against a fixture of three zones verbatim from the live DJI API fetch of 8 Dec 2026. |
| `dji-snapshot.json` | The DJI FlySafe snapshot (1,225 Australia-wide zones, generated 8 Dec 2026). |
| `fetch-dji-snapshot.mjs` | Regenerates `dji-snapshot.json` from DJI's FlySafe API (no key). |
| `layers-state.mjs` | Persisted per-layer switches + variables (pure, tested). |
| `layers-state.test.mjs` | State defaults, round-trip, corrupt-storage fallback, and loading a stored state from the old two-layer pack (the removed layer is ignored). |
| `layers-window.mjs` | The window: per-layer toggle + expandable variables (DOM). |
| `styles.css` | Pack styles, all `qld-` prefixed. |

## Adding a layer

1. Add its variables to `QLD_LAYER_VARIABLES` in `layers-state.mjs`.
2. Add a fetch + parse module beside `dji.mjs` (with a
   `*.test.mjs` next to it, in the repo's colocated style).
3. Add one entry to `QUEENSLAND_LAYERS` in `index.mjs` and a small
   controller like `createDjiController`. Nothing else changes.

## What comes next — easiest first, then medium, then hard

This release is the proof of concept: DJI only. The next layers land
one at a time, in this order, easiest first — the difficulty is
decided by the source, not the code:

1. **Flood zones, statewide** (easy) — Queensland Floodplain
   Assessment Overlay, 118 polygons, GeoJSON snapshot.
2. **BOM radar / storms** (medium) — RainViewer tiles + BOM warnings.
3. **QFES fires** (medium) — Queensland Fire Department open data.
4. **Air quality & smoke** (medium) — Queensland live air data.
5. **River heights & flood warnings** (medium) — BOM + WMIP gauges.
6. **Queensland Traffic** (medium) — QLDTraffic, road closures merged in.
7. **Rail GTFS** (medium-hard) — Translink static + realtime.
8. **Ergon power outages** (hard) — as an extension of the power
   layer, once the Energex feed question is settled.
9. **SEQ Water, dam levels & releases** (hard) — daily only, not live,
   with a link to Seqwater for the live numbers.
10. **Flood zones, detailed council studies** (hard) — one council at
    a time, starting with Brisbane / Ipswich.

**Energex** is not in this release and has no place in the queue
above: its feed is down (Cloudflare 403, CORS block, verified
8 Dec 2026). It returns only when its feed is fixed — it is not
shipped as a layer that only says "Feed unavailable".

Anywhere a live feed could get us into trouble, the rule is daily,
not live, with a link through to the live option on the official
site — so a person who wants it live gets it from the source, and
we are covered. And nothing in the pack is guessed: a claim is a
hard fact with its source named, or it is labelled unverified.

## Removing it

Delete `addons/queensland-layers/` and the hook block in
`src/main.js` (and `'addons'` from `scripts/run-unit-tests.mjs` if no
other add-on tests exist). The app starts exactly as before.

## Verification (8 Dec 2026 — DJI layer, disclaimer, Australia-wide)

- Unit tests: **28/28 pass on this VM** (`node --test
  addons/queensland-layers/*.test.mjs`, standalone copy) — DJI 17, state 11
  (including 3 disclaimer tests). The same DJI code passed 37/37 on
  Ninja and 37/37 on the Claw in the two-layer build; the 9 removed
  tests were the Energex ones, and the state tests were rewritten
  for DJI only. Run from the repo root.
- App serves: `http://localhost:4173` returns 200 on Ninja and on the
  Claw, and every pack file returns 200
  (`index.mjs`, `dji.mjs`, `dji-snapshot.json` at 217,534 bytes,
  `layers-window.mjs`, `styles.css`) — verified in the two-layer
  build, 8 Dec 2026.
- Browser test (headless Chrome 158 on Ninja, CDP-driven, fresh
  profile): the disclaimer is the first thing in the window and the
  layer row stays hidden until it is accepted; accepting it is
  remembered in localStorage and the window reopens without it. The
  layer is on by default and loads at install — the DJI status reads
  "1225 zones · DJI FlySafe snapshot 8 Dec 2026". DJI markers render
  on the globe as label cards at zone centres — Brisbane International
  Airport, Sydney Airport and Gove Airport were visible in the
  whole-Australia view. The app's search flew the camera to Brisbane
  Airport (27°22′S 153°05′E) for the close-up; at that zoom the globe
  imagery is a blur and the zone rings are not visible, so the
  close-up proves the camera reached the airport, not the zones.
  No console error breaks the globe.
- CSS fix found by the browser test: `.qld-layer-vars` had
  `display: flex`, which defeated the `hidden` attribute, so the
  Options sections were always expanded even though the DOM said
  hidden. Fixed with `[hidden]` guards in `styles.css` and proved by
  computed style (`display: none` while hidden).
- Known layout wart, observed 8 Dec: the app's own left sidebar
  (DATA LAYERS / UTILITIES / AUTHORING / VISUAL) overlaps the left
  edge of the Queensland layers window, covering part of its note
  text. The window is still usable; moving it is a design call, not
  fixed here.
