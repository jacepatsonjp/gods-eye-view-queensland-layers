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
 */
export const QLD_DISCLAIMER_STORAGE_KEY = 'gev:qld-layers:disclaimer-v1';

/** The full disclaimer text shown before the layers can be used. */
export const QLD_DISCLAIMER_TEXT = [
  'Please read this before using the Queensland layers.',
  'The layers in this window show information from public feeds — DJI FlySafe drone zones, and any layers added later. That information is provided as-is, for general information only. It is not official advice, and it may be out of date, incomplete or wrong.',
  'Before you rely on anything shown here, check the official source: DJI FlySafe and CASA for drone zones, the Bureau of Meteorology for weather, and the relevant authority for anything else. That matters most before flying a drone — a zone shown here may have changed, and one not shown here may exist.',
  'We accept no liability for reliance on this information, or for any loss or damage that follows from using it. If you are unsure, check the official source or ask the authority responsible.',
].join('\n\n');

/** The pack's layer ids, in window order. */
export const QLD_LAYER_IDS = Object.freeze(['dji']);

/**
 * A layer's variables, as the window renders them. `kind` is `checkbox`
 * or `select`; `options` only applies to `select`.
 * @typedef {object} QueenslandLayerVariable
 * @property {string} key
 * @property {string} label
 * @property {'checkbox'|'select'} kind
 * @property {string[]} [options]
 */

/** Variable definitions per layer. Add a layer's variables here. */
export const QLD_LAYER_VARIABLES = Object.freeze({
  dji: Object.freeze([
    Object.freeze({
      key: 'showWarningZones',
      label: 'Show Warning Zones (level 0)',
      kind: 'checkbox',
      default: true,
    }),
    Object.freeze({
      key: 'showEnhancedWarningZones',
      label: 'Show Enhanced Warning Zones (level 3)',
      kind: 'checkbox',
      default: true,
    }),
    Object.freeze({
      key: 'showRestrictedZones',
      label: 'Show Authorisation / Restricted Zones (levels 1, 2, 4, 8, 9)',
      kind: 'checkbox',
      default: true,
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
});

/** Defaults for one layer's variables. */
export function defaultLayerVariables(layerId) {
  const variables = QLD_LAYER_VARIABLES[layerId] ?? [];
  const out = {};
  for (const variable of variables) out[variable.key] = variable.default;
  return out;
}

/** The state a fresh install starts from. Every layer is on by default. */
export function defaultQueenslandLayersState() {
  const layers = {};
  for (const layerId of QLD_LAYER_IDS) {
    layers[layerId] = {
      on: true,
      variables: defaultLayerVariables(layerId),
    };
  }
  return { layers };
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
 * @returns {{layers: Record<string, {on: boolean, variables: object}>}}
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
    layers[layerId] = {
      on: typeof stored.on === 'boolean' ? stored.on : true,
      variables: cleanVariables(layerId, stored.variables),
    };
  }
  return { layers };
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
 * Has the disclaimer been accepted? Anything other than the stored
 * 'accepted' value — including a missing key or garbage — means no.
 */
export function loadDisclaimerAccepted(storage = defaultStorage()) {
  if (!storage || typeof storage.getItem !== 'function') return false;
  try {
    return storage.getItem(QLD_DISCLAIMER_STORAGE_KEY) === 'accepted';
  } catch {
    return false;
  }
}

/**
 * Remember (or forget) the disclaimer acceptance. Storage failures
 * are swallowed, as with the layer state.
 */
export function saveDisclaimerAccepted(
  accepted,
  storage = defaultStorage(),
) {
  if (!storage || typeof storage.setItem !== 'function') return;
  try {
    storage.setItem(
      QLD_DISCLAIMER_STORAGE_KEY,
      accepted === true ? 'accepted' : '',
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
