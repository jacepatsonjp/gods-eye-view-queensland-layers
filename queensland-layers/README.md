# Queensland layers — a shareable add-on pack for God's Eye View

One pack, one window, one toggle per layer — and, since 8 Dec 2026, one toggle per colour / height band under each layer row, so one click turns one colour on or off. Built in Brisbane in December 2026, so another Queenslander can take the pack without
taking the builder's whole setup.

**Version 0.3.0-beta.1 — 10 December 2026. Four layers: DJI FlySafe
no-fly zones, OpenAIP airspace & airfields behind a disclosure
gate, Queensland floodplain (QFAO) flood zones, and state border
outlines on state click.** See "Versioning" below. 0.1.0-beta.2 drew the DJI zones as filled polygons in DJI's own
colours — the exact shapes from DJI's own data, including the
approach/departure splays around airports — where 0.1.0-beta.1 drew
only a label marker at each zone centre. 0.1.0-beta.3 adds the OpenAIP
layer: Australia-wide airspace with real lower/upper limits per
band, plus airfields including heliports. 0.2.0-beta.1 adds the QFAO
flood layer: Queensland floodplain zones, 118 sub-basins, as a dated
snapshot. 0.3.0-beta.1 adds state border outlines on state click and
the 10 Dec 2026 fix round: the disclaimer is shown first on every
open and its acceptance is never stored, and every layer loads OFF,
fresh and stored state alike. The OpenAIP layer ships
**disabled by default** and cannot be switched on until the user
has read and agreed to its disclosure (see "The OpenAIP disclosure
gate" below); enabling it for real use is still Jace's call. The
Energex power outages layer from the earlier two-layer build is
**not** in this release: its feed is down (Energex answers HTTP
403, Cloudflare, and the browser reports a CORS block), and a proof
of concept should not ship a layer that only says "Feed
unavailable". Energex returns only when its feed is fixed — see
"What comes next" below.

## Versioning

Versioning follows Semantic Versioning (SemVer): MAJOR.MINOR.PATCH, with pre-release tags for beta work (`-beta.1`, `-beta.2`, `-rc.1`). **0.x means pre-release / in development, not stable.** A new overlay type is a new MINOR (0.1.0, 0.2.0, 0.3.0…); revisions within one overlay type are new PATCH numbers or pre-release increments (0.1.0-beta.1, 0.1.0-beta.2…). Letters (A/B/C) are **no longer version identifiers** — they survive only as internal shorthand in the mapping table below. **Version 1.0.0 is the first stable release, and only when ALL layer types are finished** — not one overlay on its own. Nothing goes to version 1.0.0 until *all* the different types of layers are finished. The next layer type — whichever is easiest — becomes **0.4.0-beta.1**, then 0.4.0-beta.2, and so on, before moving on to 0.5.0-beta.1. The working pattern is to develop each overlay in depth — how far it can go, what can be added to it — before moving on to the next overlay type, and not to rush to the next number.

| SemVer (current, primary) | Earlier numbering (superseded) | Internal shorthand | What it is |
| --- | --- | --- | --- |
| **0.1.0-beta.1** | v1.0.0 | 0.1A | DJI markers — the first DJI overlay |
| **0.1.0-beta.2** | v1.1.0 | 0.1B | DJI polygons |
| **0.1.0-beta.3** | v1.2.0 | 0.1C | OpenAIP layer added to the same DJI overlay |
| **0.2.0-beta.1** | v2.0.0 | 0.2A | QFAO flood overlay added (118 sub-basins, snapshot 9 Dec 2026) |
| **0.3.0-beta.1** | v2.1.0 | 0.3A | State borders on state click + disclaimer first on every open + everything OFF at load (10 Dec 2026 fix round) |

The current work is **0.3.0-beta.1, in development, not version 1.0.0**; the final 1.0.0 comes only when all layer types are finished.

## What it adds

- **DJI FlySafe no-fly zones** (8 Dec 2026) — DJI GEO zones across
  **Australia**, drawn on the globe as filled zone overlays in DJI's
  own colours: Warning zones in DJI yellow (#FFCC00), Enhanced
  Warning zones in DJI orange (#EE8815), each at 35% fill with a
  nearly opaque outline of the same colour, so the ground shows
  through and the area reads as shaded, as in the DJI app. The
  layer lives in the Queensland pack, but its zones cover the whole
  country — it is static information, so there was no reason to stop
  at the border. Each zone's label still names the zone and its DJI
  level (Warning, Enhanced Warning, and so on); the detail lines
  carry the zone type, the radius, the DJI zone id, and the plain
  warning that DJI FlySafe is a safety layer, not the binding
  airspace — CASA publishes the rules that bind a pilot.
- **Personal Overlays panel** — in the app's own left panel rail, as a
  **Personal Overlays** entry alongside DATA LAYERS, UTILITIES,
  AUTHORING and VISUAL (8 Dec 2026). Inside it: **Australia**, with
  the two Australia-wide layers (DJI FlySafe, OpenAIP airspace), and
  one folder per state in alphabetical order — Queensland is the only
  state being worked on, so the other seven folders are empty
  placeholders for now; Queensland-only layers built next land in the
  Queensland folder. Every time it opens, a disclaimer is shown first, before the layer can be used (see "Disclaimer" below); accepting it is kept in memory only for that open and is never stored, and it can be re-read from the **Disclaimer** link in the panel header. The layer has its own on/off switch, and its row
  shows its per-colour toggles directly underneath it (one click per
  colour / band, each with its colour as a swatch); its row also has
  an **Options** button that expands the remaining variables
  (collapsed by default). A layer's variables belong to that layer
  only — there are no global settings. Every layer loads switched off,
  fresh and stored state alike — a stored switch that says on is
  normalised off at load, so nothing auto-loads at startup; other
  per-layer variables are remembered between sessions (localStorage, key `gev:qld-layers:v1`).

DJI variables:

| Variable | Default | What it does |
| --- | --- | --- |
| Show Warning Zones (level 0) | on | Hides the yellow warning zones when off. |
| Show Enhanced Warning Zones (level 3) | on | Hides the orange enhanced-warning zones when off. |
| Show Authorisation / Restricted Zones (levels 1, 2, 4, 8, 9) | on | Hides the authorisation / restricted zones when off. |
| Only show zones with a radius of at least | Any | Filters markers by zone size (`Any` / `1 km+` / `5 km+`). |
| Auto-refresh every 15 minutes | on | Off means the layer only refreshes when you press **Refresh now**. |

The shapes are DJI's own: each zone's sub-areas, as returned by
DJI's API, draw verbatim — 2,690 polygon rings and 100 circles in
the 8 Dec 2026 snapshot, 2,790 shapes in all. The elongated
polygons around airports are the approach/departure corridors DJI
defines; they are not circles we drew. What DJI's data does **not**
carry is height variation along those corridors: every sub-area's
`height` is 0 in the Australian data, so no per-segment height is
shown and none is invented. The height a pilot may fly in an
approach corridor comes from CASA's approach surfaces (5.5 km
around a controlled aerodrome, the approach path out to 7 km,
90 m at 7–8.5 km) — that rule is in the development document, not
drawn as a height step, because DJI's data gives us no step to draw.

- **OpenAIP airspace & airfields** (8 Dec 2026) — community
  aeronautical data from OpenAIP (`openaip.net`), **CC BY-NC 4.0**,
  attribution required, across **Australia**: 1,911 airspaces with
  real lower/upper limits per band, drawn as filled polygons in
  colours stepped by lower limit (see "The OpenAIP feed" below),
  and 1,772 airfields as label markers, including 47 heliports.
  This is the height-stepped geometry DJI's data lacks — Brisbane
  CTA C01–C11 step from 1,000 FT up to FL180, and Brisbane Control
  Zone A runs GND–700 FT with B above it at 700–3,500 FT. **This is
  community data, not authoritative CASA or Airservices data**, and
  the layer says so on its face: in its blurb, in its status line,
  in the click panel for the red areas, and in a disclosure the user must agree to before
  the layer can be switched on at all (see "The OpenAIP disclosure
  gate" below). Before flying, check the official source — the AIP,
  ERSA and NOTAMs.

OpenAIP variables — per-colour, per-height toggles (8 Dec 2026, Jace: one click per colour / band, so he can look at one thing at a time). The band toggles sit directly under the layer row, each with its band colour as a swatch; the last two stay in the collapsed Options. Special-use areas answer to their type toggle, not to a band toggle, because they are red at any altitude. The old coarse toggles (controlled / special-use / Class G) are superseded — a stored value for one of them is ignored on load.

| Toggle | Colour | Default | What it shows |
| --- | --- | --- | --- |
| GND – 1,000 FT | #00ACC1 cyan | on | Airspaces whose lower limit is GND–1,000 FT |
| 1,000 – 2,500 FT | #1E88E5 blue | on | Airspaces whose lower limit is 1,000–2,500 FT |
| 2,500 – 4,500 FT | #43A047 green | on | Airspaces whose lower limit is 2,500–4,500 FT |
| 4,500 – 6,500 FT | #7CB342 light green | on | Airspaces whose lower limit is 4,500–6,500 FT |
| 6,500 – 8,500 FT | #5E35B1 deep purple | on | Airspaces whose lower limit is 6,500–8,500 FT |
| 8,500 FT – FL125 | #8E24AA purple | on | Airspaces whose lower limit is 8,500 FT–FL125 |
| FL125 and above | #D81B60 pink | on | Airspaces whose lower limit is FL125 or higher |
| Restricted areas (any altitude) | #E53935 red | on | Restricted areas, whatever their altitude |
| Danger areas (any altitude) | #E53935 red | on | Danger areas, whatever their altitude |
| Prohibited areas (any altitude) | #E53935 red | on | Prohibited areas, whatever their altitude |
| Show airfields | #0288D1 blue | on | Airfield markers (not heliports) |
| Show heliports | #00897B teal | on | Heliport markers |
| Only major airfields & heliports (all airfields when off) | — | on | On: 94 markers (IFR, international, military, heliports). Off: all 1,772 airfields. |
| Auto-refresh every 15 minutes | — | on | Off means the layer only refreshes when you press **Refresh now**. |

DJI's three zone toggles are visible under the DJI row the same way — Warning #FFCC00, Enhanced Warning #EE8815, Authorisation / Restricted #FC3424 (the red DJI colours for levels 2, 4, 9; levels 1 and 8 are authorisation blue #1072D6) — with minRadius and auto-refresh staying in Options.

- **Queensland floodplain (QFAO) flood zones** (9 Dec 2026) — statewide, 118 drainage sub-basins, 919 rings, 2,420,763 ring points, as a dated snapshot from the Queensland Government ArcGIS REST FeatureServer (layer 15), CC BY 4.0. Translucent blue polygons; its own row under Queensland, collapsed by default, with the flood warning carried in full beside it: a broad estimate, not a survey — it does not show flood depth, how often flooding happens or how likely it is, and it must not be used for decisions about a specific property. One layer at a time: switching it on switches DJI and OpenAIP off. Regenerate with `node fetch-qfao-snapshot.mjs`.
- **State border outlines** (10 Dec 2026) — Natural Earth Admin 1 – States, Provinces (10m), public domain, frozen 9 Dec 2026 in `states-snapshot.json`. Not a layer: no toggle, no status line, never in the one-layer-at-a-time rule — opening a state folder in the window draws its outline, closing it hides it. Regenerate with `node fetch-states-snapshot.mjs`.

Every airspace polygon draws; only CTA, CTR, TMA, MCTR and
special-use areas get a label (815 of the 1,911), so the globe is
not buried under labels. RMZ, ATZ, FIR sectors and the rest still
draw — they just do not label. Labels are title-only, in the app's
own standard size, and zoom-gated: they appear only when the camera
is closer than 20,000 m, so at globe or SEQ-wide zoom there are no
label bars over the map at all (8 Dec 2026, Jace: the old labels
were big black bars that buried the colours underneath). The full
detail for a red area lives in its click panel, not on the label.
The labels also register with the host's cohort cap raised to 900
(the host's maximum): its 256-entry default picks survivors by a
fixed hash, which silently dropped 559 of the 815 labels — Brisbane
CTR A/B, Oakey and Archerfield never painted anywhere until the cap
was raised (8 Dec 2026).

## Disclaimer

The first thing the Queensland layers window shows is this
disclaimer, in full, before the layer row can be used — on every
open, not just the first visit (10 Dec 2026). Accepting it is kept
in memory only, for the open panel; it is never stored, so the
disclaimer is the first thing shown every time the window is opened
— or again from the **Disclaimer** link in the window header. The exact text, also
stored as `QLD_DISCLAIMER_TEXT` in `layers-state.mjs`:

> Please read this before using the Australia and Queensland layers.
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
>
> In plain language: the layers cover Australia — Australia-wide layers, plus Queensland-specific layers. They use free public data only — no API keys, no accounts, and no locked or paywalled feeds. The data is bundled with the pack or read from public sources anyone can check, and nothing here asks you to sign in.

The disclaimer gates the window and its toggles only. Every layer
loads OFF, so nothing draws before the disclaimer is accepted. The
layer itself still says "Feed unavailable" rather than inventing data
when a source cannot be reached.

This disclaimer is not legal advice, and the wording has not been
checked by a lawyer.

## The OpenAIP disclosure gate

The OpenAIP layer carries its own disclosure, separate from the
pack's main disclaimer, because it is community data and not
authoritative. The flow, exactly as Jace specified it on
8 December 2026:

1. **The user turns the toggle on** to put the layer on.
2. **The disclosure comes up** at that point.
3. **The user has to agree to it.**
4. Once agreed, **the disclosure notice closes**.
5. Then **the overlay information from that toggle is
   allowed/shown**.

If the user does not agree — or dismisses the disclosure without
agreeing — **the toggle goes back off and nothing is shown**: no
shapes, no labels, no data. The agreement is remembered in
localStorage (key `gev:qld-layers:openaip-disclosure-v1`, value
`agreed`), so it is asked once; after that, the toggle works
directly. The gate is enforced in two places: the window only
reports a switch-on after agreement, and the layer controller
refuses to start without a stored agreement, so a stored switch
that says on without an agreement still draws nothing.

The exact disclosure text, also stored as
`OPENAIP_DISCLOSURE_TEXT` in `layers-state.mjs`:

> OpenAIP airspace — please read this before switching this layer on.
>
> The airspace and airfields in this layer come from OpenAIP (openaip.net), a community database built by aviation enthusiasts. It is community-sourced data, not authoritative CASA or Airservices Australia data, and OpenAIP itself says it is not certified and must not be used for primary navigation or flight planning.
>
> Before you fly, check the official source — the Aeronautical Information Package (AIP), the En Route Supplement Australia (ERSA) and current NOTAMs. A zone shown here may have changed, and one not shown here may exist.
>
> This is a dated snapshot from 8 December 2026, not a live feed. It will go out of date.
>
> We accept no liability for reliance on this information, or for any loss or damage that follows from using it. If you are unsure, check the official source.

**The disclosure agreement is not Jace's go-ahead for real use.**
The layer ships disabled by default, and enabling it for real use
still needs Jace's say-so. The gate proves the layer *can* be
switched on safely; it does not authorise switching it on.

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

## The OpenAIP feed

OpenAIP (`openaip.net`) is a community aeronautical database — free,
licensed **CC BY-NC 4.0** (`https://creativecommons.org/licenses/by-nc/4.0/`,
attribution required, non-commercial). Its API needs a free key
(account required); its **scheduled data exports** are free
downloads with no account and no key, served anonymously from the
public S3 bucket `openaip-system-exports` and re-created daily
(see `https://www.openaip.net/docs`, "Scheduled Data Exports"):

- Airspaces: `https://storage.openaip.net/openaip-system-exports/au_asp.geojson`
- Airfields: `https://storage.openaip.net/openaip-system-exports/au_apt.geojson`

**Why the layer ships a snapshot:** the layer ships a dated
snapshot, like the DJI layer — a fixed picture of one day, with its
date on the layer, never presented as live. `fetch-openaip-snapshot.mjs`
pulls the two exports once and writes `openaip-snapshot.json` beside
it, keeping only the fields the layer reads (name, ICAO class, type,
lower/upper limits, polygon rings for airspaces; name, ICAO code,
type, position, elevation for airfields) and dropping contributor
ids, timestamps, frequencies, runways and hours of operation.
Geometry is kept verbatim — rings are not simplified, smoothed or
redrawn, and no height is invented: the lower/upper limits are
OpenAIP's own values, as returned. Regenerate with
`node fetch-openaip-snapshot.mjs` from the pack folder whenever the
data needs refreshing — no key, no account, stdlib only.

Snapshot of 8 Dec 2026 (generated 03:14 UTC / 13:14 AEST; exports
last-modified 01:10 UTC): **1,911 airspaces, 0 skipped; 1,772
airfields, 0 skipped; 220,992 ring points in all.** Airspace
classes: A 7, C 145, D 61, E 392, G 385, Special Use 921. Airspace
types: CTA 195, CTR 41, Restricted 282, Danger 297, RMZ 342, ATZ
385, Other 369. Airfield types: Airfield Civil 1,655, Heliport
Civil 47, Military Aerodrome 19, Airport/Airfield IFR 15,
International Airport 8, plus glider sites, landing strips and the
rest. Brisbane spot-checks: CTA C01–C11 step 1,000 FT to FL180
(C01 1,000–1,500 FT AMSL, C11 FL155–FL180); Brisbane Control Zone A
GND–700 FT AMSL, B 700–3,500 FT AMSL; Archerfield CTR GND–1,500 FT;
YBBN Brisbane (elevation 4 m), YENO Enoggera heliport.

**Colours — altitude bands, this layer's own.** Each airspace
polygon fills in the colour of its lower-limit band at 30% fill
with a nearly opaque outline of the same colour. Special-use areas
(Restricted / Danger / Prohibited) are red at any altitude, so a
danger area never reads as ordinary controlled airspace. None of
these colours is DJI's yellow (#FFCC00) or orange (#EE8815):

| Lower limit | Band colour |
| --- | --- |
| GND – 1,000 FT | #00ACC1 cyan |
| 1,000 – 2,500 FT | #1E88E5 blue |
| 2,500 – 4,500 FT | #43A047 green |
| 4,500 – 6,500 FT | #7CB342 light green |
| 6,500 – 8,500 FT | #5E35B1 deep purple |
| 8,500 FT – FL125 | #8E24AA purple |
| FL125 and above | #D81B60 pink |
| Restricted / Danger / Prohibited (any altitude) | #E53935 red |

Airfield markers: sky blue #0288D1; heliports teal #00897B.

**What it is not.** OpenAIP is community data, not authoritative
CASA or Airservices data, and OpenAIP itself says it is not
certified and must not be used for primary navigation or flight
planning. The layer is a dated snapshot, not live, and it does not
show temporary restrictions (NOTAMs are not in the exports). The
authoritative version of the same picture is Airservices
Data.Airservices Groups A + B ($3,720/year) — not bought; see the
development document.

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
drawing markers), the draw port (`src/render/rendererOf.js`,
`findDraw` on the viewer the app publishes at
`window.__godsEyeView.viewer` — the seam for drawing the zone
polygons as clamped shapes), and `fromDegrees`
(`src/geo/ellipsoid.js`, for marker positions). The polygons are
drawn only when that viewer handle is there; without it the labels
still draw and the layer never fails on the shapes alone. At
install time the pack appends its own panel element into the app's
left panel stack (`#left-panel-stack`, the same stack the app
itself appends `#pp-toggles` into) — a runtime DOM append, not a
change to any core file, so the app's navigation publishes it in
the left rail on its own. It never enters the core layer catalog, layer state, or share links, and it
never writes into the repo root.

## Files

| File | What it is |
| --- | --- |
| `index.mjs` | Install/uninstall, the layer registry, the DJI and OpenAIP controllers, the disclosure-gate wiring. |
| `dji.mjs` | Snapshot URL, DJI level/type tables, parsing, overlay entries, polygon shape items, the read. |
| `dji.test.mjs` | Parsing, entry building and read errors, against a fixture of three zones verbatim from the live DJI API fetch of 8 Dec 2026. |
| `dji-snapshot.json` | The DJI FlySafe snapshot (1,225 Australia-wide zones, 2,790 sub-areas with exact polygon rings, generated 8 Dec 2026). |
| `fetch-dji-snapshot.mjs` | Regenerates `dji-snapshot.json` from DJI's FlySafe API (no key). |
| `openaip.mjs` | Snapshot URL, OpenAIP class/type tables (from the Core API schema), altitude-band colours, parsing, overlay entries, polygon shape items, the read. |
| `openaip.test.mjs` | Parsing, band colours, entry building and read errors, against a fixture verbatim from the live OpenAIP Australia exports of 8 Dec 2026. |
| `openaip-snapshot.json` | The OpenAIP snapshot (1,911 airspaces, 1,772 airfields, 220,992 ring points, generated 8 Dec 2026). |
| `fetch-openaip-snapshot.mjs` | Regenerates `openaip-snapshot.json` from OpenAIP's free exports (no key, no account). |
| `qfao.mjs` | Flood snapshot URL, QFAO parsing, overlay entries, the read. |
| `qfao.test.mjs` | Parsing, entry building and read errors. |
| `qfao-snapshot.json` | The QFAO flood snapshot (118 sub-basins, 919 rings, 2,420,763 ring points, generated 9 Dec 2026). |
| `fetch-qfao-snapshot.mjs` | Regenerates `qfao-snapshot.json` from the Queensland Government ArcGIS REST FeatureServer (no key). |
| `qfao-snapshot-features-hash.mjs` | Verifies `qfao-snapshot.json` by its features hash, independent of the generated-at stamp. |
| `states.mjs` | State border outlines, Natural Earth admin-1 parsing, the read. |
| `states.test.mjs` | Border parsing and read errors. |
| `states-snapshot.json` | The state borders snapshot (11 features, 102 rings, frozen 9 Dec 2026). |
| `fetch-states-snapshot.mjs` | Regenerates `states-snapshot.json` from Natural Earth Admin 1 – States, Provinces (10m). |
| `special-use-panel.mjs` | The special-use / NOTAM detail panel for OpenAIP restricted areas. |
| `layers-state.mjs` | Persisted per-layer switches + variables (pure, tested), the main disclaimer, and the OpenAIP disclosure text + agreement helpers. |
| `layers-state.test.mjs` | State defaults, round-trip, corrupt-storage fallback, loading a stored state from the old two-layer pack (the removed layer is ignored), and the OpenAIP disclosure agreement. |
| `layers-window.mjs` | The panel: per-layer toggle + expandable variables (DOM), the per-layer disclosure gate, the Australia → states hierarchy, and the class ownership that makes the rail item open and close a plain host panel (the app never writes `collapsed` on one). |
| `personal-overlays.test.mjs` | The state folders: eight states and territories in alphabetical order, Queensland the only active one. |
| `styles.css` | Pack styles, all `qld-` prefixed. |

## Adding a layer

1. Add its variables to `QLD_LAYER_VARIABLES` in `layers-state.mjs`.
2. Add a fetch + parse module beside `dji.mjs` (with a
   `*.test.mjs` next to it, in the repo's colocated style).
3. Add one entry to `QUEENSLAND_LAYERS` in `index.mjs` and a small
   controller like `createDjiController`. Nothing else changes.
4. If the layer needs a disclosure of its own, add its text and
   agreement helpers to `layers-state.mjs`, pass it as a
   `layerGates` entry in `index.mjs`, and let `layers-window.mjs`
   run the gate — toggle on, disclosure up, agree, disclosure
   closes, overlay allowed. A stored switch that says on without
   an agreement must still draw nothing.

## What comes next — easiest first, then medium, then hard

This release is the pack grown by two more layers: QFAO flood zones
and state borders. The next layers land one at a time, in this order,
easiest first — the difficulty is decided by the source, not the
code:

1. **BOM radar / storms** (medium) — RainViewer tiles + BOM warnings.
2. **QFES fires** (medium) — Queensland Fire Department open data.
3. **Air quality & smoke** (medium) — Queensland live air data.
4. **River heights & flood warnings** (medium) — BOM + WMIP gauges.
5. **Queensland Traffic** (medium) — QLDTraffic, road closures merged in.
6. **Rail GTFS** (medium-hard) — Translink static + realtime.
7. **Ergon power outages** (hard) — as an extension of the power
   layer, once the Energex feed question is settled.
8. **SEQ Water, dam levels & releases** (hard) — daily only, not live,
   with a link to Seqwater for the live numbers.
9. **Flood zones, detailed council studies** (hard) — one council at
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

## Verification (8 Dec 2026 — DJI layer, OpenAIP layer, disclosure gate, Australia-wide)

- Unit tests: **133/133 pass on this VM** (`node --test
  addons/queensland-layers/*.test.mjs`, standalone copy, 10 Dec 2026) — DJI 29,
  state 24 (including 3 disclaimer-text tests, 4 OpenAIP disclosure
  tests and 3 flood single-overlay/state tests), OpenAIP 57,
  personal-overlays 2, QFAO 13, states 8. Run from the repo
  root.
- App serves: `http://localhost:4173` returns 200 on Ninja, and
  every pack file returns 200 — verified in the 0.1.0-beta.3 browser test,
  8 Dec 2026 (see the development document, Proof appendix).
- Browser test (headless Chrome 158 on Ninja, CDP-driven, fresh
  profile, 8 Dec 2026): the disclaimer is the first thing in the
  window and the layer rows stay hidden until it is accepted; the
  OpenAIP row is present but off, and flipping its toggle brings
  the disclosure up — agreeing closes it and the OpenAIP polygons
  and airfield markers render; dismissing it without agreeing
  leaves the toggle off and nothing drawn. DJI markers render on
  the globe as before. Full run record:
  `gev-2026-12-08-openaip-v120-browser-test-summary.json`.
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
