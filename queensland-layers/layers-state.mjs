/**
 * Persisted state for the Queensland layers pack.
 *
 * One localStorage key holds every layer's on/off switch plus that
 * layer's own variables — never global settings, so a layer's options
 * stay scoped to that layer. Unknown or corrupt stored values fall back
 * to the defaults; a stored value the pack no longer knows about is kept
 * out of the way, never applied.
 */

export const QLD_LAYERS_STORAGE_KEY = 'gev:qld-layers:v1';

/**
 * The disclaimer dismissal lives under its own key, apart from the
 * layer switches, so accepting it never disturbs saved layer state.
 * The value is the literal string 'accepted'; anything else means
 * the disclaimer has not been accepted yet.
 *
 * NOTE, 10 Dec 2026 (Jace): acceptance is NOT persisted anymore —
 * the disclaimer is the first thing shown whenever the Personal
 * Overlays window is opened, and nothing else in the window is
 * usable until "I understand — show the layers" is clicked. The
 * key below and the load/save helpers are gone with the old
 * behaviour; the window keeps acceptance in memory only, for the
 * open panel, and forgets it when the panel closes.
 */

/** The full disclaimer text shown before the layers can be used. */
export const QLD_DISCLAIMER_TEXT = [
  'Please read this before using the Australia and Queensland layers.',
  'The layers in this window show information from public feeds — DJI FlySafe drone zones, and any layers added later. That information is provided as-is, for general information only. It is not official advice, and it may be out of date, incomplete or wrong.',
  'Before you rely on anything shown here, check the official source: DJI FlySafe and CASA for drone zones, the Bureau of Meteorology for weather, and the relevant authority for anything else. That matters most before flying a drone — a zone shown here may have changed, and one not shown here may exist.',
  'We accept no liability for reliance on this information, or for any loss or damage that follows from using it. If you are unsure, check the official source or ask the authority responsible.',
  'In plain language: the layers cover Australia — Australia-wide layers, plus Queensland-specific layers. They use free public data only — no API keys, no accounts, and no locked or paywalled feeds. The data is bundled with the pack or read from public sources anyone can check, and nothing here asks you to sign in.',
].join('\n\n');

/** The pack's layer ids, in window order. */
export const QLD_LAYER_IDS = Object.freeze(['dji', 'openaip', 'qfao']);

/**
 * The flood warning, carried in the window beside the flood data
 * in full (9 Dec 2026, Appendix B §B.4.4) — the plan's own words.
 * It is the flood wording from the plan's disclaimer: the statewide
 * flood layer is a broad estimate, not a survey, and no property
 * decision comes from it.
 */
export const QFAO_FLOOD_WARNING_TEXT =
  'Do not decide whether a property floods, is safe, or needs insurance, from the flood layers. ' +
  'The statewide flood layer is a broad estimate of areas that could be affected by flooding — ' +
  'it does not show flood depth, how often flooding happens, or how likely it is. ' +
  'For any decision about a property, check the relevant council\'s flood map and planning scheme, and get professional advice.';

/**
 * The OpenAIP disclosure — the exact text shown when the user flips
 * the OpenAIP toggle on. The layer cannot be switched on until the
 * user has read this and agreed to it (see the disclosure gate in
 * layers-window.mjs and index.mjs). The agreement is remembered
 * under its own key, so it is asked once — unlike the main
 * disclaimer, which is shown on every open and never remembered
 * (10 Dec 2026, Jace).
 * Agreeing to the disclosure is not Jace's go-ahead for real use:
 * the layer ships disabled, and enabling it for real use still
 * needs Jace's say-so (see the development document, Part 1).
 */
export const OPENAIP_DISCLOSURE_TEXT = [
  'OpenAIP airspace — please read this before switching this layer on.',
  'The airspace and airfields in this layer come from OpenAIP (openaip.net), a community database built by aviation enthusiasts. It is community-sourced data, not authoritative CASA or Airservices Australia data, and OpenAIP itself says it is not certified and must not be used for primary navigation or flight planning.',
  'Before you fly, check the official source — the Aeronautical Information Package (AIP), the En Route Supplement Australia (ERSA) and current NOTAMs. A zone shown here may have changed, and one not shown here may exist.',
  'This is a dated snapshot from 8 December 2026, not a live feed. It will go out of date.',
  'We accept no liability for reliance on this information, or for any loss or damage that follows from using it. If you are unsure, check the official source.',
].join('\n\n');

/**
 * The disclosure agreement lives under its own key, apart from the
 * layer switches, so agreeing to it never disturbs saved layer
 * state. The value is the literal string 'agreed'; anything else
 * means the disclosure has not been agreed to yet.
 */
export const OPENAIP_DISCLOSURE_STORAGE_KEY =
  'gev:qld-layers:openaip-disclosure-v1';

/**
 * A layer's variables, as the window renders them. `kind` is `checkbox`
 * or `select`; `options` only applies to `select`. `visible` marks a
 * variable the window shows directly under its layer row, with its
 * colour as a swatch (`swatch` is a `#rrggbb` hex) — one click per
 * colour / height band (8 Dec 2026, Jace: look at one thing at a
 * time, not one big on/off per layer). Variables without `visible`
 * stay in the collapsed Options section.
 * @typedef {object} QueenslandLayerVariable
 * @property {string} key
 * @property {string} label
 * @property {'checkbox'|'select'} kind
 * @property {string[]} [options]
 * @property {boolean} [visible] Shown directly under the layer row.
 * @property {string} [swatch] Colour swatch shown beside the toggle.
 */

/** Variable definitions per layer. Add a layer's variables here. */
export const QLD_LAYER_VARIABLES = Object.freeze({
  dji: Object.freeze([
    Object.freeze({
      key: 'showWarningZones',
      label: 'Show Warning Zones (level 0)',
      kind: 'checkbox',
      default: true,
      visible: true,
      swatch: '#FFCC00',
    }),
    Object.freeze({
      key: 'showEnhancedWarningZones',
      label: 'Show Enhanced Warning Zones (level 3)',
      kind: 'checkbox',
      default: true,
      visible: true,
      swatch: '#EE8815',
    }),
    Object.freeze({
      key: 'showRestrictedZones',
      label: 'Show Authorisation / Restricted Zones (levels 1, 2, 4, 8, 9)',
      kind: 'checkbox',
      default: true,
      visible: true,
      // DJI colours the restricted group two ways — authorisation
      // blue #1072D6 (levels 1, 8) and restricted red #FC3424
      // (levels 2, 4, 9) — so the swatch is the red, the colour a
      // pilot meets most often in this group.
      swatch: '#FC3424',
    }),
    Object.freeze({
      key: 'minRadius',
      label: 'Only show zones with a radius of at least',
      kind: 'select',
      options: Object.freeze(['Any', '1 km+', '5 km+']),
      default: 'Any',
    }),
    Object.freeze({
      key: 'autoRefresh',
      label: 'Auto-refresh every 15 minutes',
      kind: 'checkbox',
      default: true,
    }),
  ]),
  openaip: Object.freeze([
    // Per-colour, per-height toggles (8 Dec 2026, Jace): one toggle
    // per altitude band, keyed on the airspace's lower limit — the
    // same bands and colours as OPENAIP_ALTITUDE_BANDS in
    // openaip.mjs — plus one toggle per special-use type. They
    // replace the old coarse showControlled / showSpecialUse /
    // showClassG variables (superseded 8 Dec 2026: a stored value
    // for one of those keys is ignored on load, never applied —
    // see cleanVariables — because the coarse groups no longer
    // filter anything). Special-use areas answer to their type
    // toggle, not to a band toggle, because they are red at any
    // altitude (see airspaceBandIndex in openaip.mjs).
    Object.freeze({
      key: 'showBand0',
      label: 'GND – 1,000 FT',
      kind: 'checkbox',
      default: true,
      visible: true,
      swatch: '#00ACC1',
    }),
    Object.freeze({
      key: 'showBand1',
      label: '1,000 – 2,500 FT',
      kind: 'checkbox',
      default: true,
      visible: true,
      swatch: '#1E88E5',
    }),
    Object.freeze({
      key: 'showBand2',
      label: '2,500 – 4,500 FT',
      kind: 'checkbox',
      default: true,
      visible: true,
      swatch: '#43A047',
    }),
    Object.freeze({
      key: 'showBand3',
      label: '4,500 – 6,500 FT',
      kind: 'checkbox',
      default: true,
      visible: true,
      swatch: '#7CB342',
    }),
    Object.freeze({
      key: 'showBand4',
      label: '6,500 – 8,500 FT',
      kind: 'checkbox',
      default: true,
      visible: true,
      swatch: '#5E35B1',
    }),
    Object.freeze({
      key: 'showBand5',
      label: '8,500 FT – FL125',
      kind: 'checkbox',
      default: true,
      visible: true,
      swatch: '#8E24AA',
    }),
    Object.freeze({
      key: 'showBand6',
      label: 'FL125 and above',
      kind: 'checkbox',
      default: true,
      visible: true,
      swatch: '#D81B60',
    }),
    Object.freeze({
      key: 'showRestricted',
      label: 'Restricted areas (any altitude)',
      kind: 'checkbox',
      default: true,
      visible: true,
      swatch: '#E53935',
    }),
    Object.freeze({
      key: 'showDanger',
      label: 'Danger areas (any altitude)',
      kind: 'checkbox',
      default: true,
      visible: true,
      swatch: '#E53935',
    }),
    Object.freeze({
      key: 'showProhibited',
      label: 'Prohibited areas (any altitude)',
      kind: 'checkbox',
      default: true,
      visible: true,
      swatch: '#E53935',
    }),
    Object.freeze({
      key: 'showAirfields',
      label: 'Show airfields',
      kind: 'checkbox',
      default: true,
      visible: true,
      swatch: '#0288D1',
    }),
    Object.freeze({
      key: 'showHeliports',
      label: 'Show heliports',
      kind: 'checkbox',
      default: true,
      visible: true,
      swatch: '#00897B',
    }),
    Object.freeze({
      key: 'majorAirfieldsOnly',
      label: 'Only major airfields & heliports (all airfields when off)',
      kind: 'checkbox',
      default: true,
    }),
    Object.freeze({
      key: 'autoRefresh',
      label: 'Auto-refresh every 15 minutes',
      kind: 'checkbox',
      default: true,
    }),
  ]),
  // Flood (QFAO), 9 Dec 2026: no band toggles — one polygon set,
  // one toggle. The only variable is the same auto-refresh the
  // other layers carry (a refresh re-reads the bundled snapshot;
  // the data only changes when someone regenerates it).
  qfao: Object.freeze([
    Object.freeze({
      key: 'autoRefresh',
      label: 'Auto-refresh every 15 minutes',
      kind: 'checkbox',
      default: true,
    }),
  ]),
});

/** Defaults for one layer's variables. */
export function defaultLayerVariables(layerId) {
  const variables = QLD_LAYER_VARIABLES[layerId] ?? [];
  const out = {};
  for (const variable of variables) out[variable.key] = variable.default;
  return out;
}

/**
 * The state a fresh install starts from. Every layer is OFF — 10 Dec
 * 2026 (Jace): nothing auto-loads at startup, which is what the
 * DJI-on default used to cost in load time. The user switches on
 * what they want, when they want it.
 *
 * One layer at a time, always — 9 Dec 2026 (Jace): the "Compare
 * two layers" switch is gone, checkbox and behaviour both. Switching
 * one layer on switches the others off, no opt-in to show two. A
 * stored `compare` value from before is ignored on load and never
 * written back — there is no compare state left to round-trip.
 *
 * Collapsible sections, 9 Dec 2026 (Jace): each layer's toggles
 * live in a section under its header, collapsed by default —
 * click the header to pull the toggles down, click again to roll
 * them back up. `sections` remembers which are open, the same way
 * the layer switches are remembered; a section the pack has
 * never seen (a new layer, or stored state from before sections
 * existed) starts collapsed. The same pattern applies to every
 * layer added later — flood included — because the window builds
 * one section per layer from this state, never per-layer code.
 */
export function defaultQueenslandLayersState() {
  const layers = {};
  for (const layerId of QLD_LAYER_IDS) {
    layers[layerId] = {
      on: false,
      variables: defaultLayerVariables(layerId),
    };
  }
  const sections = {};
  for (const layerId of QLD_LAYER_IDS) sections[layerId] = false;
  return { layers, sections };
}

/**
 * A copy of state with one layer switched on and every other layer
 * switched off — the one-layer-at-a-time rule (9 Dec 2026, Jace),
 * as a pure function so it is unit-testable and the window's
 * onToggle and the install's stored-state cleanup both use the
 * same rule instead of each re-implementing it. Switching a layer
 * off leaves the others exactly as they were.
 */
export function applySingleOverlayOn(state, layerId) {
  const next = structuredClone(state);
  if (!next.layers || typeof next.layers !== 'object') next.layers = {};
  for (const id of QLD_LAYER_IDS) {
    if (!next.layers[id]) {
      next.layers[id] = { on: false, variables: defaultLayerVariables(id) };
    }
    next.layers[id].on = id === layerId;
  }
  return next;
}

/** A copy of state with one layer's section opened or closed. */
export function setQueenslandLayerSectionOpen(state, layerId, open) {
  const next = structuredClone(state);
  if (!next.sections || typeof next.sections !== 'object') next.sections = {};
  next.sections[layerId] = open === true;
  return next;
}

function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function cleanVariables(layerId, stored) {
  const defaults = defaultLayerVariables(layerId);
  if (!stored || typeof stored !== 'object') return defaults;
  const out = { ...defaults };
  for (const variable of QLD_LAYER_VARIABLES[layerId] ?? []) {
    const value = stored[variable.key];
    if (variable.kind === 'checkbox') {
      if (typeof value === 'boolean') out[variable.key] = value;
    } else if (
      variable.kind === 'select' &&
      variable.options.includes(value)
    ) {
      out[variable.key] = value;
    }
  }
  return out;
}

/**
 * Load persisted state, merged over the defaults. Garbage in storage
 * never breaks the window — it just falls back to defaults.
 * @param {Pick<Storage, 'getItem'>|null} [storage]
 * @returns {{layers: Record<string, {on: boolean, variables: object}>, sections: Record<string, boolean>}}
 */
export function loadQueenslandLayersState(storage = defaultStorage()) {
  const defaults = defaultQueenslandLayersState();
  if (!storage || typeof storage.getItem !== 'function') return defaults;
  let parsed = null;
  try {
    const raw = storage.getItem(QLD_LAYERS_STORAGE_KEY);
    if (raw) parsed = JSON.parse(raw);
  } catch {
    return defaults;
  }
  if (!parsed || typeof parsed !== 'object') return defaults;
  const layers = { ...defaults.layers };
  const storedLayers =
    parsed.layers && typeof parsed.layers === 'object' ? parsed.layers : {};
  for (const layerId of QLD_LAYER_IDS) {
    const stored = storedLayers[layerId];
    if (!stored || typeof stored !== 'object') continue;
    // A stored switch is ignored, 10 Dec 2026 (Jace): every layer
    // loads OFF — fresh load and stored state alike — so a machine
    // that saved DJI on does not auto-load it at startup. Only the
    // layer's own variables (band toggles and the like) are carried
    // over; they are display filters, not load cost, and they apply
    // when the user switches the layer on.
    layers[layerId] = {
      on: false,
      variables: cleanVariables(layerId, stored.variables),
    };
  }
  // Section state the same way: only a stored boolean opens a
  // section — anything else, including state saved before
  // sections existed, means collapsed (the default). A stored
  // `compare` value (from before the compare switch was removed,
  // 9 Dec 2026) is ignored here and never written back — there is
  // no compare state left for it to re-enable.
  const storedSections =
    parsed.sections && typeof parsed.sections === 'object'
      ? parsed.sections
      : {};
  const sections = {};
  for (const layerId of QLD_LAYER_IDS) {
    sections[layerId] = storedSections[layerId] === true;
  }
  return {
    layers,
    sections,
  };
}

/**
 * Persist state. Storage failures are swallowed so private browsing
 * never breaks the toggles.
 * @param {{layers: object}} state
 * @param {Pick<Storage, 'setItem'>|null} [storage]
 */
export function saveQueenslandLayersState(state, storage = defaultStorage()) {
  if (!storage || typeof storage.setItem !== 'function') return;
  try {
    storage.setItem(QLD_LAYERS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage unavailable
  }
}

/** A copy of state with one layer switched on or off. */
export function setQueenslandLayerOn(state, layerId, on) {
  const next = structuredClone(state);
  if (!next.layers[layerId]) next.layers[layerId] = { on, variables: {} };
  next.layers[layerId].on = on === true;
  return next;
}

/** A copy of state with one layer variable changed. */
export function setQueenslandLayerVariable(state, layerId, key, value) {
  const next = structuredClone(state);
  if (!next.layers[layerId])
    next.layers[layerId] = { on: true, variables: defaultLayerVariables(layerId) };
  next.layers[layerId].variables[key] = value;
  return next;
}

/**
 * Has the OpenAIP disclosure been agreed to? Anything other than
 * the stored 'agreed' value — including a missing key or garbage —
 * means no.
 */
export function loadOpenaipDisclosureAgreed(storage = defaultStorage()) {
  if (!storage || typeof storage.getItem !== 'function') return false;
  try {
    return storage.getItem(OPENAIP_DISCLOSURE_STORAGE_KEY) === 'agreed';
  } catch {
    return false;
  }
}

/**
 * Remember (or forget) the OpenAIP disclosure agreement. Storage
 * failures are swallowed, as with the layer state.
 */
export function saveOpenaipDisclosureAgreed(
  agreed,
  storage = defaultStorage(),
) {
  if (!storage || typeof storage.setItem !== 'function') return;
  try {
    storage.setItem(
      OPENAIP_DISCLOSURE_STORAGE_KEY,
      agreed === true ? 'agreed' : '',
    );
  } catch {
    // storage unavailable
  }
}

/**
 * The `minRadius` select value in metres (0 for `Any`). The value is
 * `1 km+` / `5 km+`, so kilometres are converted, not read as metres.
 */
export function minRadiusValue(value) {
  if (typeof value !== 'string') return 0;
  const match = value.match(/^([\d.]+)\s*km\+$/);
  if (!match) return 0;
  const km = Number.parseFloat(match[1]);
  return Number.isFinite(km) ? Math.round(km * 1000) : 0;
}
