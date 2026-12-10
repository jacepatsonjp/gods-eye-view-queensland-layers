/**
 * OpenAIP airspace + airfields (Australia-wide).
 *
 * The data is OpenAIP's own scheduled data exports — the complete
 * dataset as downloadable GeoJSON, served anonymously from the public
 * S3 bucket `openaip-system-exports`, no account, no key (see
 * https://www.openaip.net/docs, "Scheduled Data Exports"). The
 * exports are re-created daily by OpenAIP. `fetch-openaip-snapshot.mjs`
 * pulls the Australia airspace (`au_asp.geojson`) and airfield
 * (`au_apt.geojson`) exports once and ships them as a dated snapshot
 * (`openaip-snapshot.json`) beside this module, keeping only the
 * fields the layer reads. Geometry is kept verbatim — rings are not
 * simplified, smoothed or redrawn, and no height is invented: the
 * lower/upper limits are OpenAIP's own values, as returned.
 *
 * Licence: OpenAIP data is licensed CC BY-NC 4.0
 * (https://creativecommons.org/licenses/by-nc/4.0/) — attribution
 * required, non-commercial.
 *
 * What this data is, and what it is not: OpenAIP is a community
 * database — aviation enthusiasts contribute the data, and OpenAIP
 * itself says it is not certified and must not be used for primary
 * navigation or flight planning. It is NOT authoritative CASA or
 * Airservices data. The layer says so in its blurb, in its status
 * line, in a disclosure the user must agree to before the layer can
 * be switched on at all (see the disclosure gate in layers-state.mjs
 * / layers-window.mjs / index.mjs), and in the click panel for the
 * three red special-use types — but not on the labels themselves,
 * which are title-only tags (see `airspaceToOverlayEntry` below).
 * Before flying, check the official source: the AIP, ERSA and NOTAMs.
 *
 * How it draws: only the topmost airspace at a point carries a
 * fill — a diagonal hatch in its band colour — and every other
 * airspace draws outline-only, so nineteen stacked airspaces over
 * Brisbane no longer bury the ground beneath them (stack fix,
 * 8 Dec 2026; see `computeTopmostFills` and `airspaceToShapeItems`
 * below). The hatch and outline colours step with the airspace's
 * lower limit — the altitude bands read as bands on the globe —
 * with special-use areas (Restricted / Danger / Prohibited) in red
 * whatever their altitude. Airfields draw as label markers at
 * their points. The colours are this layer's own; they are
 * deliberately distinct from DJI's yellow (#FFCC00) and orange
 * (#EE8815) so the two layers never read as one.
 *
 * Enum values below are OpenAIP's own, from the Core API schema
 * (https://api.core.openaip.net/api/system/specs/v1/schema.json,
 * fetched 8 Dec 2026): airspace `type`, airspace `icaoClass` and
 * airport `type`. Limit units are read from the data itself and
 * cross-checked against known values — YBBN elevation 4 with unit 0
 * is 4 metres, Brisbane CTA C01 lower 1000 with unit 1 is 1,000 FT,
 * C11 upper 180 with unit 6 is FL180 — so unit 0 is metres, unit 1
 * is feet, unit 6 is flight level; datum 0 is GND, 1 is AMSL, 2 is
 * standard (flight levels).
 */

/** The bundled snapshot, resolved against this module. */
export const OPENAIP_SNAPSHOT_URL = new URL(
  './openaip-snapshot.json',
  import.meta.url,
).toString();
/** Re-read the snapshot every 15 minutes, on the same cadence as the other layers. */
export const OPENAIP_REFRESH_MS = 15 * 60 * 1000;

/** The overlay source id this layer draws under. */
export const OPENAIP_OVERLAY_SOURCE_ID = 'qld-openaip';
/** The overlay source id this layer's airfields draw under. */
export const OPENAIP_AIRFIELDS_SOURCE_ID = 'qld-openaip-airfields';

/** The draw-port set id this layer's airspace polygons draw under. */
export const OPENAIP_SHAPES_SET_ID = 'qld-openaip-polygons';

/**
 * How the airspace polygons draw (stack fix, 8 Dec 2026): only the
 * topmost airspace at a point carries a fill — a diagonal hatch in
 * its band colour — and every other airspace draws outline-only.
 * The outline is the band colour, nearly opaque, at width 2, so the
 * boundary stays readable at any zoom. The hatch is an image fill:
 * one 45° line per tile on a transparent tile, so the satellite
 * imagery shows through the gaps and only the hatch lines carry the
 * band colour.
 *
 * Why: the v1.2.0 rendering filled every airspace solid at 0.3
 * alpha, and 19 airspaces cover the Brisbane point — stacking to
 * 99.89% combined opacity, burying the imagery and the DJI amber
 * (0.07% amber with both layers on, against 32.21% DJI-only). The
 * topmost rule (see `computeTopmostFills`) leaves 2 filled polygons
 * over the Brisbane point instead of 19, and the hatch keeps the
 * band colour readable without covering the ground. Measured 8 Dec
 * 2026, browser test on Ninja: both layers on, amber 20.5% at
 * 25,000 m and 4.7% at 60,000 m, against 0.07% before.
 *
 * A hatch fill cannot use the `overlay` clamp target — the renderer
 * refuses image fills for overlay shapes — so hatch items clamp to
 * `both` instead (still clamped to the ground: terrain and 3D
 * tiles). Outline-only items keep the `overlay` target. No drape
 * artefacts were observed at 25,000 m or 60,000 m over Brisbane.
 *
 * Superseded v1.2.0 values (kept here so the change is reversible):
 * every airspace filled solid at OPENAIP_FILL_ALPHA 0.3, outline
 * width 1. The old rendering is one constant change away — but it
 * is the rendering that buried the imagery, so do not restore it
 * without re-measuring.
 */
export const OPENAIP_OUTLINE_ALPHA = 0.9;
export const OPENAIP_OUTLINE_WIDTH = 2;
/** Hatch stroke opacity (the image carries its own alpha). */
export const OPENAIP_HATCH_ALPHA = 0.9;
/** Hatch tile size on the ground, degrees (~0.005 deg ≈ 500 m). */
export const OPENAIP_HATCH_TILE_DEG = 0.005;

/**
 * Label zoom gate, 8 Dec 2026 (Jace): OpenAIP labels only paint when
 * the camera is close. This is the app's own `maxDistance` on the
 * entry — the host fades the label out itself with its `distanceFade`
 * (full alpha below 0.7×, gone at 1×), so no camera listener and no
 * entry rebuild is needed. 20,000 m keeps a Brisbane label fully
 * readable at 10,000 m camera height and gone by 25,000 m — globe
 * and SEQ-wide included — while labels at the screen edge, whose
 * slant distance runs longer than the camera height, stay inside
 * full alpha at 10,000 m.
 */
export const OPENAIP_LABEL_MAX_DISTANCE_M = 20000;

/**
 * Label cohort limit, 8 Dec 2026: the app's overlay host caps each
 * source's paintable cohort at 256 entries by default
 * (`DEFAULT_COHORT_LIMIT`, `src/overlays/worldOverlay.js`), and the
 * survivors are picked by a FIXED hash — `_cohortHash`, FNV-1a over
 * the entry id (`stableIdentityHash`, `src/data/detectionCohort.js`)
 * — not by distance or importance. Our snapshot has 815 labelled
 * airspaces, so the default silently dropped 559 of them: D629A
 * (hash-rank 77) painted while Brisbane CTR A (756), CTR B (715),
 * Oakey CTR (670) and Archerfield CTR (343) never painted anywhere,
 * at any zoom — proven by reproducing the hash ranking locally and
 * by a runtime A/B that ruled out maxDistance, details and priority.
 * The host lets a source raise its cap to its hard max
 * (`MAX_SOURCE_COHORT_LIMIT` = 900, `src/overlays/worldOverlayTokens.js`)
 * via the `cohortLimit` option on `setOverlayEntries`, so the labels
 * register with 900: all 815 fit, with 85 headroom. If a later
 * snapshot ever tops 900 labelled airspaces, the fix is to split the
 * labels across sources, not to raise this further — 900 is the
 * host's ceiling.
 */
export const OPENAIP_LABEL_COHORT_LIMIT = 900;

/**
 * A `#rrggbb` colour at `alpha`, as a renderer colour `[r, g, b, a]`
 * in 0..1 — the same conversion as the app's `hexColor` in
 * `src/render/color.js`, kept here so this module stays free of
 * app imports and its tests run standalone.
 */
export function hexToRgba(hex, alpha = 1) {
  const n = Number.parseInt(String(hex).slice(1), 16);
  if (!Number.isFinite(n)) return [0, 0, 0, alpha];
  return [
    ((n >> 16) & 255) / 255,
    ((n >> 8) & 255) / 255,
    (n & 255) / 255,
    alpha,
  ];
}

/** ICAO airspace classes, as OpenAIP numbers them (Core API schema). */
export const OPENAIP_ICAO_CLASSES = Object.freeze({
  0: 'A',
  1: 'B',
  2: 'C',
  3: 'D',
  4: 'E',
  5: 'F',
  6: 'G',
  8: 'Unclassified / Special Use Airspace',
});

export function openaipClassName(icaoClass) {
  if (icaoClass === 8) return 'Special Use Airspace';
  return OPENAIP_ICAO_CLASSES[icaoClass] ?? `Class ${icaoClass}`;
}

/** Airspace types, as OpenAIP numbers them (Core API schema). */
export const OPENAIP_AIRSPACE_TYPES = Object.freeze({
  0: 'Other',
  1: 'Restricted',
  2: 'Danger',
  3: 'Prohibited',
  4: 'Controlled Tower Region (CTR)',
  5: 'Transponder Mandatory Zone (TMZ)',
  6: 'Radio Mandatory Zone (RMZ)',
  7: 'Terminal Maneuvering Area (TMA)',
  8: 'Temporary Reserved Area (TRA)',
  9: 'Temporary Segregated Area (TSA)',
  10: 'Flight Information Region (FIR)',
  11: 'Upper Flight Information Region (UIR)',
  12: 'Air Defense Identification Zone (ADIZ)',
  13: 'Airport Traffic Zone (ATZ)',
  14: 'Military Airport Traffic Zone (MATZ)',
  15: 'Airway',
  16: 'Military Training Route (MTR)',
  17: 'Alert Area',
  18: 'Warning Area',
  19: 'Protected Area',
  20: 'Helicopter Traffic Zone (HTZ)',
  21: 'Gliding Sector',
  22: 'Transponder Setting (TRP)',
  23: 'Traffic Information Zone (TIZ)',
  24: 'Traffic Information Area (TIA)',
  25: 'Military Training Area (MTA)',
  26: 'Control Area (CTA)',
  27: 'ACC Sector (ACC)',
  28: 'Aerial Sporting Or Recreational Activity',
  29: 'Low Altitude Overflight Restriction',
  30: 'Military Route (MRT)',
  31: 'TSA/TRA Feeding Route (TFR)',
  32: 'VFR Sector',
  33: 'FIS Sector',
  34: 'Lower Traffic Area (LTA)',
  35: 'Upper Traffic Area (UTA)',
  36: 'Military Controlled Tower Region (MCTR)',
});

export function openaipAirspaceTypeName(type) {
  return OPENAIP_AIRSPACE_TYPES[type] ?? 'Airspace';
}

/** Airfield (airport) types, as OpenAIP numbers them (Core API schema). */
export const OPENAIP_AIRFIELD_TYPES = Object.freeze({
  0: 'Airport (civil/military)',
  1: 'Glider Site',
  2: 'Airfield Civil',
  3: 'International Airport',
  4: 'Heliport Military',
  5: 'Military Aerodrome',
  6: 'Ultra Light Flying Site',
  7: 'Heliport Civil',
  8: 'Aerodrome Closed',
  9: 'Airport / Airfield IFR',
  10: 'Airfield Water',
  11: 'Landing Strip',
  12: 'Agricultural Landing Strip',
  13: 'Altiport',
});

export function openaipAirfieldTypeName(type) {
  return OPENAIP_AIRFIELD_TYPES[type] ?? 'Airfield';
}

/** Airfield types shown when "Only major airfields & heliports" is on. */
export const OPENAIP_MAJOR_AIRFIELD_TYPES = Object.freeze([0, 3, 4, 5, 7, 9]);

export function isHeliport(type) {
  return type === 4 || type === 7;
}

/** Airfield label accent: heliports teal, everything else sky blue. */
export const OPENAIP_AIRFIELD_ACCENT = '#0288D1';
export const OPENAIP_HELIPORT_ACCENT = '#00897B';

/**
 * The colour-to-altitude mapping for airspace polygons. Bands step
 * with the airspace's LOWER limit, so the stepped CTA bands around
 * an airport read as steps on the globe; special-use areas
 * (Restricted / Danger / Prohibited) are red at any altitude, so a
 * danger area never reads as ordinary controlled airspace. None of
 * these colours is DJI's yellow (#FFCC00) or orange (#EE8815).
 *
 *   lower limit          band colour
 *   GND – 1,000 FT       #00ACC1 cyan
 *   1,000 – 2,500 FT     #1E88E5 blue
 *   2,500 – 4,500 FT     #43A047 green
 *   4,500 – 6,500 FT     #7CB342 light green
 *   6,500 – 8,500 FT     #5E35B1 deep purple
 *   8,500 FT – FL125     #8E24AA purple
 *   FL125 and above      #D81B60 pink
 *   Restricted/Danger/Prohibited (any altitude)  #E53935 red
 */
export const OPENAIP_ALTITUDE_BANDS = Object.freeze([
  Object.freeze({ upToFeet: 1000, color: '#00ACC1', label: 'GND – 1,000 FT' }),
  Object.freeze({ upToFeet: 2500, color: '#1E88E5', label: '1,000 – 2,500 FT' }),
  Object.freeze({ upToFeet: 4500, color: '#43A047', label: '2,500 – 4,500 FT' }),
  Object.freeze({ upToFeet: 6500, color: '#7CB342', label: '4,500 – 6,500 FT' }),
  Object.freeze({ upToFeet: 8500, color: '#5E35B1', label: '6,500 – 8,500 FT' }),
  Object.freeze({ upToFeet: 12500, color: '#8E24AA', label: '8,500 FT – FL125' }),
  Object.freeze({ upToFeet: Infinity, color: '#D81B60', label: 'FL125 and above' }),
]);
export const OPENAIP_SPECIAL_USE_COLOR = '#E53935';

/** Is this a special-use area (Restricted / Danger / Prohibited)? */
export function isSpecialUseAirspace(airspace) {
  const type = airspace?.type;
  return type === 1 || type === 2 || type === 3;
}

/**
 * One OpenAIP limit ({value, unit, datum}) in feet, for banding.
 * Unit 6 is flight level (×100), unit 1 is feet, unit 0 is metres
 * (×3.28084); anything else is taken as feet. A GND datum with
 * value 0 is 0. Returns null when the limit is missing.
 */
export function limitFeet(limit) {
  if (!limit || typeof limit !== 'object') return null;
  const value = Number(limit.value);
  if (!Number.isFinite(value)) return null;
  if (limit.unit === 6) return value * 100;
  if (limit.unit === 0) return value * 3.28084;
  return value;
}

/** The band colour for one airspace, from its lower limit. */
export function airspaceBandColor(airspace) {
  if (isSpecialUseAirspace(airspace)) return OPENAIP_SPECIAL_USE_COLOR;
  const feet = limitFeet(airspace.lower);
  const lower = feet === null ? 0 : feet;
  for (const band of OPENAIP_ALTITUDE_BANDS) {
    if (lower < band.upToFeet) return band.color;
  }
  return OPENAIP_ALTITUDE_BANDS[OPENAIP_ALTITUDE_BANDS.length - 1].color;
}

/** The band label for one airspace, from its lower limit. */
export function airspaceBandLabel(airspace) {
  if (isSpecialUseAirspace(airspace)) return 'Special use';
  const feet = limitFeet(airspace.lower);
  const lower = feet === null ? 0 : feet;
  for (const band of OPENAIP_ALTITUDE_BANDS) {
    if (lower < band.upToFeet) return band.label;
  }
  return OPENAIP_ALTITUDE_BANDS[OPENAIP_ALTITUDE_BANDS.length - 1].label;
}

/**
 * The per-colour toggle that controls one airspace (8 Dec 2026,
 * Jace: one click per colour / height band, so he can look at one
 * thing at a time). Returns the band index 0–6 for an ordinary
 * airspace, or the string `'special'` for a special-use area
 * (Restricted / Danger / Prohibited) — special-use areas answer to
 * their own type toggle, not to a band toggle, because they are red
 * at any altitude and a band toggle would hide them by height
 * instead of by what they are.
 */
export function airspaceBandIndex(airspace) {
  if (isSpecialUseAirspace(airspace)) return 'special';
  const feet = limitFeet(airspace.lower);
  const lower = feet === null ? 0 : feet;
  for (let i = 0; i < OPENAIP_ALTITUDE_BANDS.length; i++) {
    if (lower < OPENAIP_ALTITUDE_BANDS[i].upToFeet) return i;
  }
  return OPENAIP_ALTITUDE_BANDS.length - 1;
}

/** The layer-variable key for one altitude band (index 0–6). */
export const OPENAIP_BAND_VARIABLE_KEYS = Object.freeze([
  'showBand0',
  'showBand1',
  'showBand2',
  'showBand3',
  'showBand4',
  'showBand5',
  'showBand6',
]);

/**
 * The layer-variable key for one special-use type, by OpenAIP type
 * code: 1 Restricted, 2 Danger, 3 Prohibited. Any other type has no
 * special-use toggle and returns null.
 */
export const OPENAIP_SPECIAL_USE_VARIABLE_KEYS = Object.freeze({
  1: 'showRestricted',
  2: 'showDanger',
  3: 'showProhibited',
});

export function specialUseToggleKey(airspace) {
  return OPENAIP_SPECIAL_USE_VARIABLE_KEYS[airspace?.type] ?? null;
}

/* ---- Click-for-detail side panel, 8 Dec 2026 (Jace) ---- */

/**
 * The plain-language line for each special-use type, shown in the
 * click-for-detail side panel. Written for a pilot reading the map,
 * not for a lawyer: what the type means in practice. Danger is a
 * warning, not a ban — an aircraft may fly through, at its own
 * risk — while Restricted needs permission and Prohibited is no
 * entry at any time. Keyed by OpenAIP type code: 1 Restricted,
 * 2 Danger, 3 Prohibited.
 */
export const SPECIAL_USE_MEANINGS = Object.freeze({
  1: 'Entry needs permission from the controlling authority. Do not enter without it — check the AIP and ERSA for who controls this area and how to get clearance.',
  2: 'Hazardous activity can take place here — military training, live firing and similar. You may fly through, but at your own risk: check the NOTAMs first to see whether it is active, and stay clear while it is.',
  3: 'No entry, at any time. Do not fly here.',
});

/**
 * Is this airspace NOTAM-activated? OpenAIP marks activation in the
 * name itself — `D629A GLASSHOUSE [NOTAM]` — so the tag is the
 * signal. An area without the tag is not marked active in this
 * snapshot; that is not a promise it is inactive, only that this
 * snapshot does not say so — the panel says that, and points at the
 * current NOTAMs.
 * @param {object} airspace
 */
export function isNotamActivated(airspace) {
  return (
    typeof airspace?.name === 'string' &&
    airspace.name.toUpperCase().includes('[NOTAM]')
  );
}

/**
 * The snapshot's date as the panel shows it — `8 Dec 2026` — from
 * the snapshot's `generatedAt` (UTC, read in Brisbane time, so the
 * date is the one Jace sees). `null` or an unreadable value reads
 * as 'date unknown', never as a guessed date.
 * @param {string|null} [generatedAt]
 */
export function formatSnapshotDateLabel(generatedAt) {
  if (typeof generatedAt !== 'string' || !generatedAt.trim())
    return 'date unknown';
  const date = new Date(generatedAt);
  if (Number.isNaN(date.getTime())) return 'date unknown';
  return date.toLocaleDateString('en-AU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Australia/Brisbane',
  });
}

/**
 * The liability line for the side panel, in the same words as the
 * OpenAIP disclosure the user agreed to before the layer could
 * switch on (layers-state.mjs `OPENAIP_DISCLOSURE_TEXT`). It is in
 * the panel itself, not only in the toggle disclosure, because the
 * panel is the place a pilot reads one area's detail — and this
 * panel is part of the liability cover. This is not legal advice,
 * and the wording has not been checked by a lawyer.
 * @param {string} snapshotLabel The snapshot date, as `formatSnapshotDateLabel` returns it.
 */
export function specialUseLiabilityText(snapshotLabel) {
  return (
    `OpenAIP community data (CC BY-NC 4.0), snapshot ${snapshotLabel} — ` +
    'community-sourced, not authoritative CASA or Airservices Australia data. ' +
    'OpenAIP itself says it is not certified and must not be used for primary ' +
    'navigation or flight planning. Before you fly, check the official source — ' +
    'the AIP, ERSA and current NOTAMs. A zone shown here may have changed, and ' +
    'one not shown here may exist. We accept no liability for reliance on this ' +
    'information, or for any loss or damage that follows from using it.'
  );
}

/**
 * Everything the side panel shows for one special-use airspace
 * (Restricted / Danger / Prohibited), or null for any other
 * airspace — only the three red types get a panel (8 Dec 2026,
 * Jace). The type is handled generically from its OpenAIP code, so
 * a Prohibited area works the moment one appears in a later
 * snapshot, even though this snapshot has none (0 Prohibited of
 * 1,911 airspaces, 8 Dec 2026). Limits are OpenAIP's own values,
 * as returned — nothing is invented.
 * @param {object} airspace A parsed airspace (see `parseOpenaipAirspace`).
 * @param {object} [options]
 * @param {string|null} [options.generatedAt] The snapshot's `generatedAt`, for the source line.
 * @returns {object|null} The panel detail, or null when not special-use.
 */
export function specialUseDetail(airspace, { generatedAt = null } = {}) {
  if (!isSpecialUseAirspace(airspace)) return null;
  const snapshotLabel = formatSnapshotDateLabel(generatedAt);
  const notamActive = isNotamActivated(airspace);
  return {
    name: airspace.name,
    type: airspace.type,
    typeName: openaipAirspaceTypeName(airspace.type),
    limits: formatLimits(airspace.lower, airspace.upper),
    notamActive,
    notamLine: notamActive
      ? 'NOTAM-activated — OpenAIP marks this area [NOTAM], so it is switched on by NOTAM. Check the current NOTAM before flying: it may be active now, or not.'
      : 'No [NOTAM] marker on this area in this snapshot — check the current NOTAMs before flying, because activation can change.',
    meaning:
      SPECIAL_USE_MEANINGS[airspace.type] ??
      'Special-use airspace. Check the AIP, ERSA and current NOTAMs before flying.',
    sourceLine: `OpenAIP community data (CC BY-NC 4.0) · snapshot ${snapshotLabel}`,
    liability: specialUseLiabilityText(snapshotLabel),
  };
}

/**
 * The special-use airspace covering a lon/lat, if any — the one a
 * click on the globe at that point is a click on. Ranked the same
 * way as the topmost-fill rule (`airspacePriorityKey`): lowest
 * lower limit first, then smallest area, so the most specific
 * area wins where several overlap. Only the three red types are
 * ever returned; any other airspace covering the point is ignored.
 * @param {number} lon
 * @param {number} lat
 * @param {Array<object>} airspaces Parsed airspaces.
 * @returns {{airspace: object, index: number}|null}
 */
export function specialUseAtPoint(lon, lat, airspaces) {
  if (
    !Number.isFinite(lon) ||
    !Number.isFinite(lat) ||
    !Array.isArray(airspaces)
  )
    return null;
  let best = null;
  let bestKey = null;
  for (let i = 0; i < airspaces.length; i++) {
    const airspace = airspaces[i];
    if (!isSpecialUseAirspace(airspace)) continue;
    if (!pointInAirspace(lon, lat, airspace)) continue;
    const key = airspacePriorityKey(airspace);
    if (bestKey === null || comparePriorityKeys(key, bestKey) < 0) {
      best = { airspace, index: i };
      bestKey = key;
    }
  }
  return best;
}

/**
 * The snapshot index of an OpenAIP overlay label entry id —
 * `openaip:123` — or null when the id is not one of ours. The
 * click handler reads the label a click landed on through this,
 * so a click on a special-use area's label opens its panel.
 * @param {unknown} id
 */
export function parseOpenaipEntryId(id) {
  if (typeof id !== 'string') return null;
  const match = /^openaip:(\d+)$/.exec(id);
  if (!match) return null;
  const index = Number(match[1]);
  return Number.isInteger(index) && index >= 0 ? index : null;
}

/**
 * Is this airspace switched on in the layer's variables? A
 * special-use area is controlled by its own type toggle
 * (showRestricted / showDanger / showProhibited); any other
 * airspace is controlled by its altitude-band toggle
 * (showBand0–showBand6). A toggle that is missing from the
 * variables object counts as on — the stored state always carries
 * every key (layers-state.mjs fills defaults), so a missing key
 * only ever means an older or partial variables object, and the
 * safe fallback is to show.
 * @param {object} airspace
 * @param {object} [variables]
 */
export function openaipAirspaceShown(airspace, variables = {}) {
  const key = specialUseToggleKey(airspace);
  if (key) return variables[key] !== false;
  const index = airspaceBandIndex(airspace);
  return variables[OPENAIP_BAND_VARIABLE_KEYS[index]] !== false;
}

/**
 * Is this airfield switched on in the layer's variables? Heliports
 * have their own toggle (showHeliports); every other airfield
 * answers to showAirfields. The major-airfields filter
 * (majorAirfieldsOnly) is applied separately by the caller.
 * @param {object} airfield
 * @param {object} [variables]
 */
export function openaipAirfieldShown(airfield, variables = {}) {
  if (isHeliport(airfield.type)) return variables.showHeliports !== false;
  return variables.showAirfields !== false;
}

/**
 * Which variable group one airspace belongs to. Special-use first
 * (Restricted / Danger / Prohibited, whatever its class), then
 * controlled (CTA / CTR / TMA / MCTR, or ICAO class A, C, D or E),
 * then everything else — Class G, RMZ, ATZ and the rest — in the
 * Class G group.
 *
 * NOTE (8 Dec 2026): this grouping no longer drives what is shown
 * — the per-band / per-type toggles in `openaipAirspaceShown`
 * replaced the old showControlled / showSpecialUse / showClassG
 * variables, which are removed from layers-state.mjs. The grouping
 * is kept because it is still a useful description of an airspace
 * (and its tests still pass); nothing filters on it any more.
 */
export function airspaceGroup(airspace) {
  if (isSpecialUseAirspace(airspace)) return 'special';
  if (
    airspace.type === 4 ||
    airspace.type === 7 ||
    airspace.type === 26 ||
    airspace.type === 36 ||
    airspace.icaoClass === 0 ||
    airspace.icaoClass === 2 ||
    airspace.icaoClass === 3 ||
    airspace.icaoClass === 4
  )
    return 'controlled';
  return 'classG';
}

/** Format one OpenAIP limit for display: `GND`, `1,000 FT AMSL`, `FL180`. */
export function formatLimit(limit) {
  if (!limit || typeof limit !== 'object') return 'unknown';
  const value = asFiniteNumber(limit.value);
  if (value === null) return 'unknown';
  if (limit.datum === 0 && value === 0) return 'GND';
  if (limit.unit === 6) return `FL${value}`;
  const datum =
    limit.datum === 0 ? ' GND' : limit.datum === 1 ? ' AMSL' : limit.datum === 2 ? ' STD' : '';
  if (limit.unit === 0) return `${value.toLocaleString('en-AU')} m${datum}`;
  return `${value.toLocaleString('en-AU')} FT${datum}`;
}

/** Format a vertical range: `GND – 700 FT AMSL`, `1,000 – 1,500 FT AMSL`. */
export function formatLimits(lower, upper) {
  return `${formatLimit(lower)} – ${formatLimit(upper)}`;
}

/** Format an elevation in metres: `4 m`. */
export function formatElevation(elevation) {
  if (!elevation || typeof elevation !== 'object') return 'unknown';
  const value = asFiniteNumber(elevation.value);
  if (value === null) return 'unknown';
  if (elevation.unit === 0) return `${value.toLocaleString('en-AU')} m`;
  if (elevation.unit === 1)
    return `${Math.round(value * 0.3048).toLocaleString('en-AU')} m`;
  return `${value.toLocaleString('en-AU')} m`;
}

/** @typedef {'network'|'http'|'invalid'} OpenaipFeedErrorKind */

/** The snapshot could not be read, with a machine-readable reason. */
export class OpenaipFeedError extends Error {
  /**
   * @param {OpenaipFeedErrorKind} kind
   * @param {string} message
   */
  constructor(kind, message) {
    super(message);
    this.name = 'OpenaipFeedError';
    this.kind = kind;
  }
}

const asFiniteNumber = (value) => {
  // Number(null) is 0, so null must be rejected explicitly — a
  // missing elevation is unknown, not 0 m.
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/**
 * One OpenAIP airspace, as the globe needs it. Rings are the
 * snapshot's rings verbatim; a ring with too few distinct corners is
 * dropped, not fixed up. Limits are kept as OpenAIP returns them.
 * @typedef {object} OpenaipAirspace
 * @property {string} name
 * @property {number} icaoClass OpenAIP ICAO class code (0, 2, 3, 4, 6, 8, ...).
 * @property {number} type OpenAIP airspace type code.
 * @property {{value:number,unit:number,datum:number}|null} lower
 * @property {{value:number,unit:number,datum:number}|null} upper
 * @property {Array<Array<[number, number]>>} rings Closed [lon, lat] rings.
 */
export function parseOpenaipAirspace(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const rings = [];
  if (Array.isArray(raw.rings)) {
    for (const ring of raw.rings) {
      if (!Array.isArray(ring)) continue;
      const points = [];
      for (const point of ring) {
        if (!Array.isArray(point)) continue;
        const lon = asFiniteNumber(point[0]);
        const lat = asFiniteNumber(point[1]);
        if (lon === null || lat === null) continue;
        if (lat < -90 || lat > 90 || lon < -180 || lon > 180) continue;
        points.push([lon, lat]);
      }
      const distinct = new Set(points.map(([x, y]) => `${x},${y}`));
      if (points.length >= 4 && distinct.size >= 3) rings.push(points);
    }
  }
  if (rings.length === 0) return null;
  const limit = (value) => {
    if (!value || typeof value !== 'object') return null;
    const n = asFiniteNumber(value.value);
    if (n === null) return null;
    return {
      value: n,
      unit: asFiniteNumber(value.unit) ?? -1,
      datum: asFiniteNumber(value.datum) ?? -1,
    };
  };
  return {
    name:
      typeof raw.name === 'string' && raw.name.trim()
        ? raw.name.trim()
        : 'Unnamed airspace',
    icaoClass: asFiniteNumber(raw.icaoClass) ?? -1,
    type: asFiniteNumber(raw.type) ?? -1,
    lower: limit(raw.lower),
    upper: limit(raw.upper),
    rings,
  };
}

/**
 * One OpenAIP airfield, as the globe needs it.
 * @typedef {object} OpenaipAirfield
 * @property {string} name
 * @property {string|null} icao
 * @property {number} type OpenAIP airfield type code.
 * @property {number} lon
 * @property {number} lat
 * @property {{value:number|null,unit:number}} elevation
 */
export function parseOpenaipAirfield(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const lon = asFiniteNumber(raw.lon);
  const lat = asFiniteNumber(raw.lat);
  if (lon === null || lat === null) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return {
    name:
      typeof raw.name === 'string' && raw.name.trim()
        ? raw.name.trim()
        : 'Unnamed airfield',
    icao:
      typeof raw.icao === 'string' && raw.icao.trim() ? raw.icao.trim() : null,
    type: asFiniteNumber(raw.type) ?? -1,
    lon,
    lat,
    elevation: {
      value:
        raw.elevation && typeof raw.elevation === 'object'
          ? (asFiniteNumber(raw.elevation.value) ?? null)
          : null,
      unit:
        raw.elevation && typeof raw.elevation === 'object'
          ? (asFiniteNumber(raw.elevation.unit) ?? -1)
          : -1,
    },
  };
}

/**
 * Parse a whole snapshot document. Never throws on bad shapes:
 * unusable airspaces and airfields are counted in `skipped` and the
 * rest still render.
 * @param {unknown} doc
 * @returns {{airspaces: OpenaipAirspace[], airfields: OpenaipAirfield[], skippedAirspaces: number, skippedAirfields: number, generatedAt: string|null}}
 */
export function parseOpenaipSnapshot(doc) {
  const airspaces = [];
  let skippedAirspaces = 0;
  for (const raw of Array.isArray(doc?.airspaces) ? doc.airspaces : []) {
    const kept = parseOpenaipAirspace(raw);
    if (kept) airspaces.push(kept);
    else skippedAirspaces += 1;
  }
  const airfields = [];
  let skippedAirfields = 0;
  for (const raw of Array.isArray(doc?.airfields) ? doc.airfields : []) {
    const kept = parseOpenaipAirfield(raw);
    if (kept) airfields.push(kept);
    else skippedAirfields += 1;
  }
  const generatedAt =
    typeof doc?.generatedAt === 'string' && doc.generatedAt.trim()
      ? doc.generatedAt.trim()
      : null;
  return { airspaces, airfields, skippedAirspaces, skippedAirfields, generatedAt };
}

/** The centroid of an airspace's first ring, for its label position. */
export function airspaceCentroid(airspace) {
  const ring = airspace.rings?.[0] ?? [];
  if (ring.length === 0) return null;
  let lon = 0;
  let lat = 0;
  for (const [x, y] of ring) {
    lon += x;
    lat += y;
  }
  return { lon: lon / ring.length, lat: lat / ring.length };
}

/* ---- Stack fix, 8 Dec 2026: topmost-fill ranking ---- */

/** Shoelace area of one ring, in square degrees. */
export function ringAreaDeg2(ring) {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}

/** An airspace's area: its smallest ring's area (outer ring when one). */
export function airspaceAreaDeg2(airspace) {
  const rings = airspace.rings ?? [];
  if (rings.length === 0) return Infinity;
  return Math.min(...rings.map(ringAreaDeg2));
}

/** Bounding box of an airspace's rings, for the point-in-polygon prefilter. */
export function airspaceBBox(airspace) {
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const ring of airspace.rings ?? []) {
    for (const [lon, lat] of ring) {
      if (lon < west) west = lon;
      if (lon > east) east = lon;
      if (lat < south) south = lat;
      if (lat > north) north = lat;
    }
  }
  return { west, south, east, north };
}

/** Ray-casting point-in-ring test. */
export function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    if (y1 > lat !== y2 > lat) {
      const xin = ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1;
      if (lon < xin) inside = !inside;
    }
  }
  return inside;
}

/** Is a lon/lat inside any ring of this airspace? */
export function pointInAirspace(lon, lat, airspace) {
  const box = airspaceBBox(airspace);
  if (lon < box.west || lon > box.east || lat < box.south || lat > box.north)
    return false;
  return (airspace.rings ?? []).some((ring) => pointInRing(lon, lat, ring));
}

/**
 * Priority order for the topmost rule: special-use areas first
 * (Restricted / Danger / Prohibited), then the lowest lower limit
 * (the airspace nearest the ground matters most to a drone pilot),
 * then the smallest area (the most specific airspace wins a tie).
 * Lower sorts first.
 */
export function airspacePriorityKey(airspace) {
  const special = isSpecialUseAirspace(airspace) ? 0 : 1;
  const feet = limitFeet(airspace.lower);
  const lower = feet === null ? 0 : feet;
  return [special, lower, airspaceAreaDeg2(airspace)];
}

function comparePriorityKeys(a, b) {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

/**
 * Which airspaces get a fill under the topmost rule. An airspace
 * is topmost when no higher-priority airspace covers its first
 * ring's centroid (see `airspacePriorityKey`: special-use first,
 * then lowest lower limit, then smallest area). The rule is exact
 * at the centroid only — away from it, a filled polygon can still
 * overlap a higher-priority one, so a point can still carry two
 * fills (measured: 2 filled polygons cover the Brisbane point,
 * against 19 filled under the v1.2.0 behaviour; 1,047 of 1,911
 * airspaces keep a fill Australia-wide). A bbox prefilter keeps
 * the O(n^2) check fast: the 1,911-airspace snapshot computes in
 * about 0.2 s.
 * @param {Array<object>} airspaces Parsed airspaces.
 * @returns {{filled: Set<number>}} Snapshot indices that get a fill.
 */
export function computeTopmostFills(airspaces) {
  const keys = airspaces.map(airspacePriorityKey);
  const boxes = airspaces.map(airspaceBBox);
  const centroids = airspaces.map((a) => airspaceCentroid(a));
  const order = airspaces
    .map((_, i) => i)
    .sort((a, b) => comparePriorityKeys(keys[a], keys[b]) || a - b);
  const rank = new Map(order.map((idx, r) => [idx, r]));
  const filled = new Set();
  for (let i = 0; i < airspaces.length; i++) {
    const centroid = centroids[i];
    if (!centroid) continue;
    let covered = false;
    for (const j of order) {
      if (rank.get(j) >= rank.get(i)) break;
      const box = boxes[j];
      if (
        centroid.lon < box.west ||
        centroid.lon > box.east ||
        centroid.lat < box.south ||
        centroid.lat > box.north
      )
        continue;
      if (
        airspaces[j].rings.some((ring) =>
          pointInRing(centroid.lon, centroid.lat, ring),
        )
      ) {
        covered = true;
        break;
      }
    }
    if (!covered) filled.add(i);
  }
  return { filled };
}

/**
 * A diagonal-hatch tile as a draw-port image fill: one 45° line,
 * corner to corner, so the lines join seamlessly across tiles. The
 * tile is transparent elsewhere, so the satellite imagery shows
 * through the gaps and only the hatch lines carry the band colour.
 * `repeat` is [tiles across, tiles down] over the polygon's extent.
 */
export function hatchFill(color, alpha, repeat) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">` +
    `<line x1="0" y1="16" x2="16" y2="0" stroke="${color}" stroke-width="2" stroke-opacity="${alpha}"/></svg>`;
  return { image: { svg }, repeat };
}

/**
 * Hatch tiling for one airspace: repeats sized so one tile covers
 * about OPENAIP_HATCH_TILE_DEG on the ground in each direction, so
 * the hatch spacing stays roughly constant whatever the polygon's
 * size (a fixed repeat would pack a FIR dense and stretch a CTR).
 */
export function hatchRepeatFor(airspace) {
  const box = airspaceBBox(airspace);
  const tile = OPENAIP_HATCH_TILE_DEG > 0 ? OPENAIP_HATCH_TILE_DEG : 0.02;
  return [
    Math.max(1, Math.round((box.east - box.west) / tile)),
    Math.max(1, Math.round((box.north - box.south) / tile)),
  ];
}

/**
 * Airspace types that get a label marker. Every airspace draws its
 * polygon; only CTA, CTR, TMA, MCTR and special-use areas get a
 * label, so the globe is not buried under 1,911 labels. RMZ, ATZ,
 * FIR sectors and the rest still draw — they just do not label.
 */
export const OPENAIP_LABELLED_TYPES = Object.freeze([1, 2, 3, 4, 7, 26, 36]);

export function airspaceLabelled(airspace) {
  return OPENAIP_LABELLED_TYPES.includes(airspace.type);
}

/**
 * One OpenAIP airspace as a world-overlay label entry. The label
 * rides at the polygon centroid as a title-only tag in the app's
 * own label standard (19 px tall, 10 px title font); the class and
 * limits ride in `micro`, and the full detail lives in the click
 * panel for the three red types. The label only paints when the
 * camera is close — see `OPENAIP_LABEL_MAX_DISTANCE_M`.
 * @param {OpenaipAirspace} airspace
 * @param {number} index Position in the snapshot, for a stable id.
 * @param {object} [options]
 * @param {Function} [options.toPosition] (lon, lat) => {x, y, z}; defaults
 *   to a plain pass-through for tests, the app passes `fromDegrees`.
 * @returns {object|null} A worldOverlay entry, or null with no centroid.
 */
export function airspaceToOverlayEntry(
  airspace,
  index,
  { toPosition = (lon, lat) => ({ lon, lat }) } = {},
) {
  const centroid = airspaceCentroid(airspace);
  if (!centroid) return null;
  const className = openaipClassName(airspace.icaoClass);
  const typeName = openaipAirspaceTypeName(airspace.type);
  const band = airspaceBandLabel(airspace);
  return {
    id: `openaip:${index}`,
    position: () => toPosition(centroid.lon, centroid.lat, 0),
    variant: 'label',
    title: airspace.name,
    micro: `Class ${className} · ${formatLimits(airspace.lower, airspace.upper)}`,
    meta: typeName,
    // Title-only label, 8 Dec 2026 (Jace): the app's label painter
    // draws the title alone, but its measurer sizes the bar from
    // the title AND every detail line — four detail lines, the
    // longest the ~110-character liability sentence, sized the bar
    // ~71 px tall and ~600 px wide with one small line of text.
    // Details stay out of the label; the band, class and limits
    // ride in `micro` and the accessibility label, the full detail
    // lives in the click panel for the three red types, and the
    // liability wording stays in the blurb, status line, disclosure
    // and panel. With no details the bar measures to the app's own
    // label standard: 19 px tall (4 px padding + 11 px title +
    // 4 px padding), 10 px title font — the text large relative
    // to the bar.
    details: [],
    // Zoom gate: the host fades the label out past this distance.
    maxDistance: OPENAIP_LABEL_MAX_DISTANCE_M,
    accent: airspaceBandColor(airspace),
    priority: 1000,
    accessibilityLabel:
      `${airspace.name}: OpenAIP class ${className} ${typeName}, ${formatLimits(airspace.lower, airspace.upper)}, altitude band ${band}`,
  };
}

/**
 * One OpenAIP airspace as draw-port shape items: its rings verbatim,
 * one item per ring. A filled airspace (`options.filled`, the
 * topmost ones — see `computeTopmostFills`) draws a diagonal hatch
 * in its band colour; any other airspace draws outline-only (no
 * `fill`, so the renderer builds the outline and no fill). The
 * outline is the band colour nearly opaque at width 2. Hatch items
 * clamp to `both` — the renderer refuses image fills for `overlay`
 * shapes — and outline-only items keep the `overlay` target, so
 * they drape over the globe and its 3D tiles and are never hidden
 * under them. Measured 8 Dec 2026 (browser test on Ninja): with
 * both layers on, DJI amber reads 20.5% at 25,000 m, against 0.07%
 * under the old solid fills.
 * @param {OpenaipAirspace} airspace
 * @param {number} index Position in the snapshot, for a stable id.
 * @param {object} [options]
 * @param {boolean} [options.filled] Draw the hatch fill (default true).
 * @returns {Array<object>} Draw-port shape items.
 */
export function airspaceToShapeItems(airspace, index, { filled = true } = {}) {
  const color = airspaceBandColor(airspace);
  let fill = null;
  let clampTo = 'overlay';
  if (filled) {
    fill = hatchFill(color, OPENAIP_HATCH_ALPHA, hatchRepeatFor(airspace));
    clampTo = 'both';
  }
  const outline = hexToRgba(color, OPENAIP_OUTLINE_ALPHA);
  const meta = {
    name: airspace.name,
    openaipIndex: index,
    icaoClass: airspace.icaoClass,
    className: openaipClassName(airspace.icaoClass),
    type: openaipAirspaceTypeName(airspace.type),
    limits: formatLimits(airspace.lower, airspace.upper),
    band: airspaceBandLabel(airspace),
    filled,
  };
  return airspace.rings.map((ring, ringIndex) => ({
    id: `openaip:${index}:r${ringIndex}`,
    geometry: {
      kind: 'polygon',
      rings: [ring.map(([lon, lat]) => ({ lon, lat }))],
    },
    fill,
    outline,
    outlineWidth: OPENAIP_OUTLINE_WIDTH,
    height: 'clampGround',
    clampTo,
    meta,
  }));
}

/**
 * One OpenAIP airfield as a world-overlay label entry — a
 * title-only tag in the app's own label standard (see
 * `airspaceToOverlayEntry` for why the label carries no details),
 * zoom-gated by `OPENAIP_LABEL_MAX_DISTANCE_M`.
 * @param {OpenaipAirfield} airfield
 * @param {number} index Position in the snapshot, for a stable id.
 * @param {object} [options]
 * @param {Function} [options.toPosition] (lon, lat) => {x, y, z}.
 * @returns {object} A worldOverlay entry.
 */
export function airfieldToOverlayEntry(
  airfield,
  index,
  { toPosition = (lon, lat) => ({ lon, lat }) } = {},
) {
  const typeName = openaipAirfieldTypeName(airfield.type);
  const code = airfield.icao ? ` · ${airfield.icao}` : '';
  return {
    id: `openaip-apt:${index}`,
    position: () => toPosition(airfield.lon, airfield.lat, 0),
    variant: 'label',
    title: airfield.name,
    micro: `${typeName}${code}`,
    meta: typeName,
    // Title-only label (see airspaceToOverlayEntry): details inflate
    // the measured bar without ever being painted. The type, ICAO
    // and elevation ride in `micro` and the accessibility label.
    details: [],
    // Zoom gate: the host fades the label out past this distance.
    maxDistance: OPENAIP_LABEL_MAX_DISTANCE_M,
    accent: isHeliport(airfield.type)
      ? OPENAIP_HELIPORT_ACCENT
      : OPENAIP_AIRFIELD_ACCENT,
    priority: 500,
    accessibilityLabel:
      `${airfield.name}: OpenAIP ${typeName}${code ? `, ${airfield.icao}` : ''}, elevation ${formatElevation(airfield.elevation)}`,
  };
}

/**
 * Read the bundled snapshot and parse it. Throws OpenaipFeedError
 * with kind `http` for a bad status, `network` when the request
 * itself fails, and `invalid` when the body is not the expected
 * snapshot.
 * @param {object} [options]
 * @param {Function} [options.fetchImpl] Defaults to global fetch.
 * @param {string} [options.url] Defaults to the bundled snapshot.
 * @param {number} [options.timeoutMs] Defaults to 15 s.
 * @returns {Promise<{airspaces: OpenaipAirspace[], airfields: OpenaipAirfield[], skippedAirspaces: number, skippedAirfields: number, generatedAt: string|null, fetchedAt: Date}>}
 */
export async function fetchOpenaipData({
  fetchImpl = globalThis.fetch,
  url = OPENAIP_SNAPSHOT_URL,
  timeoutMs = 15_000,
} = {}) {
  if (typeof fetchImpl !== 'function')
    throw new OpenaipFeedError('network', 'No fetch available in this page');
  let response;
  try {
    response = await fetchImpl(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { Accept: 'application/json' },
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError')
      throw new OpenaipFeedError(
        'network',
        `OpenAIP snapshot timed out after ${Math.round(timeoutMs / 1000)}s`,
      );
    throw new OpenaipFeedError(
      'network',
      `Could not read the OpenAIP snapshot (${error?.message || 'network error'})`,
    );
  }
  if (!response.ok)
    throw new OpenaipFeedError(
      'http',
      `OpenAIP snapshot answered HTTP ${response.status}`,
    );
  let doc;
  try {
    doc = await response.json();
  } catch {
    throw new OpenaipFeedError('invalid', 'OpenAIP snapshot did not return JSON');
  }
  const parsed = parseOpenaipSnapshot(doc);
  if (!Array.isArray(doc?.airspaces) || !Array.isArray(doc?.airfields))
    throw new OpenaipFeedError(
      'invalid',
      'OpenAIP snapshot is not the expected airspace/airfield lists',
    );
  return { ...parsed, fetchedAt: new Date() };
}
