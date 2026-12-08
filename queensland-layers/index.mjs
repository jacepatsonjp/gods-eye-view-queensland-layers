/**
 * Queensland layers — a self-contained, removable add-on pack for
 * God's Eye View. One pack, one window, one toggle per layer, and each
 * layer's variables live with that layer.
 *
 * Install: `installQueenslandLayers()` (called once from src/main.js).
 * Remove: delete this folder and the hook in src/main.js — nothing in
 * the core app depends on it, and the pack never writes into the core
 * catalog, layer state, or share links.
 */
import './styles.css';
import { overlayHost } from '../../src/app/layers/overlayHost.js';
import { fromDegrees } from '../../src/geo/ellipsoid.js';
import {
  DJI_LEVEL_GROUPS,
  DJI_OVERLAY_SOURCE_ID,
  DJI_REFRESH_MS,
  fetchDjiZones,
  zoneToOverlayEntry,
} from './dji.mjs';
import {
  QLD_DISCLAIMER_TEXT,
  QLD_LAYER_VARIABLES,
  loadDisclaimerAccepted,
  loadQueenslandLayersState,
  minRadiusValue,
  saveDisclaimerAccepted,
  saveQueenslandLayersState,
  setQueenslandLayerOn,
  setQueenslandLayerVariable,
} from './layers-state.mjs';
import {
  createQueenslandLayersButton,
  createQueenslandLayersWindow,
} from './layers-window.mjs';

/**
 * The pack's layer registry, in window order. To add a layer (BOM radar,
 * QFES fires, ...): add its variables to layers-state.mjs, its fetch +
 * parse module beside dji.mjs, and one entry here with its own
 * controller below. Nothing else in the pack needs to change.
 */
export const QUEENSLAND_LAYERS = Object.freeze([
  Object.freeze({
    id: 'dji',
    title: 'DJI FlySafe no-fly zones',
    blurb:
      'DJI GEO zones across Australia, from a dated DJI FlySafe snapshot — airports, military fields and restricted areas.',
    variables: QLD_LAYER_VARIABLES.dji,
  }),
]);

const formatTime = (date) =>
  date.toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit' });

const formatCount = (value) => value.toLocaleString('en-AU');

function describeDjiResult({ zones, generatedAt, fetchedAt }) {
  const date = generatedAt ? new Date(generatedAt) : null;
  const snapshot = date
    ? `snapshot ${date.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}`
    : 'snapshot, date unknown';
  if (zones.length === 0) return `No DJI zones in Queensland (${snapshot})`;
  const noun = zones.length === 1 ? 'zone' : 'zones';
  return (
    `${zones.length} ${noun} · DJI FlySafe ${snapshot} · ` +
    `checked ${formatTime(fetchedAt)}`
  );
}

function describeDjiError(error) {
  if (error?.kind === 'network')
    return `Feed unavailable — ${error.message}`;
  if (error?.kind === 'invalid')
    return 'Feed unavailable — DJI snapshot is not the expected zone list.';
  return `Feed unavailable — ${error?.message ?? 'unknown error'}`;
}

/** Is this zone's level switched on in the layer's variables? */
function djiLevelShown(level, variables) {
  if (DJI_LEVEL_GROUPS.warning.includes(level))
    return variables.showWarningZones === true;
  if (DJI_LEVEL_GROUPS.enhanced.includes(level))
    return variables.showEnhancedWarningZones === true;
  if (DJI_LEVEL_GROUPS.restricted.includes(level))
    return variables.showRestrictedZones === true;
  return true;
}

/**
 * Own the DJI layer: read the bundled snapshot, draw, refresh, and
 * stop. Entries are drawn through the app's overlay host under
 * `qld-dji`; turning the layer off hides the source without touching
 * any other layer. The snapshot is static data, so a refresh re-reads
 * the bundled file — the zones only change when someone regenerates
 * the snapshot with `fetch-dji-snapshot.mjs`.
 * @param {object} options
 * @param {() => {on: boolean, variables: object}} options.getState
 * @param {(text: string) => void} options.setStatus
 */
function createDjiController({ getState, setStatus }) {
  let timer = null;
  let inflight = false;
  let disposed = false;
  let lastZones = null;

  const applyVariables = () => {
    if (!lastZones) return;
    const { variables } = getState();
    const min = minRadiusValue(variables.minRadius);
    const shown = lastZones.filter(
      (zone) =>
        zone.radius >= min && djiLevelShown(zone.level, variables),
    );
    overlayHost.setEntries(
      DJI_OVERLAY_SOURCE_ID,
      shown.map((zone) =>
        zoneToOverlayEntry(zone, {
          toPosition: (lon, lat, height) => fromDegrees(lon, lat, height),
        }),
      ),
    );
  };

  const refresh = async () => {
    if (inflight || disposed) return;
    inflight = true;
    setStatus('Loading DJI zones…');
    try {
      const result = await fetchDjiZones();
      if (disposed) return;
      lastZones = result.zones;
      applyVariables();
      overlayHost.setVisible(DJI_OVERLAY_SOURCE_ID, true);
      setStatus(describeDjiResult(result));
    } catch (error) {
      if (disposed) return;
      lastZones = null;
      overlayHost.clearSource(DJI_OVERLAY_SOURCE_ID);
      setStatus(describeDjiError(error));
    } finally {
      inflight = false;
    }
  };

  const armTimer = () => {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    if (getState().variables.autoRefresh === true)
      timer = setInterval(refresh, DJI_REFRESH_MS);
  };

  return {
    start() {
      armTimer();
      refresh();
    },
    stop() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      overlayHost.setVisible(DJI_OVERLAY_SOURCE_ID, false);
    },
    refresh,
    variablesChanged() {
      applyVariables();
      armTimer();
    },
    dispose() {
      disposed = true;
      if (timer) clearInterval(timer);
      overlayHost.clearSource(DJI_OVERLAY_SOURCE_ID);
    },
  };
}

let installed = null;

/**
 * Install the pack: add the QLD Layers button, build the window, and
 * start every layer that is switched on. Safe to call once; a second
 * call returns the existing install. The window opens on a first install
 * so the pack is discoverable; afterwards it starts closed.
 * @returns {{uninstall: () => void}}
 */
export function installQueenslandLayers() {
  if (installed) return installed;

  let state = loadQueenslandLayersState();
  const hadStoredState = (() => {
    try {
      return globalThis.localStorage?.getItem('gev:qld-layers:v1') != null;
    } catch {
      return false;
    }
  })();

  const controllers = new Map();
  let windowHandle = null;

  const persist = () => saveQueenslandLayersState(state);

  const setStatus = (id, text) => windowHandle?.setStatus(id, text);

  const dji = createDjiController({
    getState: () => state.layers.dji,
    setStatus: (text) => setStatus('dji', text),
  });
  controllers.set('dji', dji);

  const applyLayer = (id) => {
    const controller = controllers.get(id);
    if (!controller) return;
    if (state.layers[id]?.on) controller.start();
    else controller.stop();
  };

  windowHandle = createQueenslandLayersWindow({
    layers: QUEENSLAND_LAYERS,
    state,
    onToggle(id, on) {
      state = setQueenslandLayerOn(state, id, on);
      persist();
      applyLayer(id);
    },
    onVariableChange(id, key, value) {
      state = setQueenslandLayerVariable(state, id, key, value);
      persist();
      controllers.get(id)?.variablesChanged();
    },
    onRefresh(id) {
      controllers.get(id)?.refresh();
    },
    // The disclaimer is the first thing in the window and gates the
    // layer rows until it is accepted. The acceptance is remembered
    // in localStorage, so it only appears on the first visit.
    disclaimerText: QLD_DISCLAIMER_TEXT,
    disclaimerAccepted: loadDisclaimerAccepted(),
    onDisclaimerAccepted() {
      saveDisclaimerAccepted(true);
    },
  });

  const button = createQueenslandLayersButton({
    onClick() {
      windowHandle.open();
    },
  });
  document.body.append(button, windowHandle.element);

  for (const layer of QUEENSLAND_LAYERS) applyLayer(layer.id);
  if (!hadStoredState) windowHandle.open();

  installed = {
    uninstall() {
      for (const controller of controllers.values()) controller.dispose();
      windowHandle.destroy();
      button.remove();
      installed = null;
    },
  };
  return installed;
}

/** Remove the pack at runtime (same effect as deleting the folder). */
export function uninstallQueenslandLayers() {
  installed?.uninstall();
}
