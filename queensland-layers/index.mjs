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
import { findDraw } from '../../src/render/rendererOf.js';
import {
  DJI_LABEL_COHORT_LIMIT,
  DJI_LEVEL_GROUPS,
  DJI_REFRESH_MS,
  DJI_SHAPES_SET_ID,
  fetchDjiZones,
  partitionDjiLabelEntries,
  zoneToShapeItems,
} from './dji.mjs';
import {
  OPENAIP_AIRFIELDS_SOURCE_ID,
  OPENAIP_LABEL_COHORT_LIMIT,
  OPENAIP_MAJOR_AIRFIELD_TYPES,
  OPENAIP_OVERLAY_SOURCE_ID,
  OPENAIP_REFRESH_MS,
  OPENAIP_SHAPES_SET_ID,
  airfieldToOverlayEntry,
  airspaceLabelled,
  airspaceToOverlayEntry,
  airspaceToShapeItems,
  computeTopmostFills,
  fetchOpenaipData,
  isSpecialUseAirspace,
  openaipAirfieldShown,
  openaipAirspaceShown,
  parseOpenaipEntryId,
  specialUseAtPoint,
  specialUseDetail,
} from './openaip.mjs';
import {
  QFAO_REFRESH_MS,
  QFAO_SHAPES_SET_ID,
  describeQfaoResult,
  fetchQfaoData,
  qfaoAtPoint,
  qfaoClickDetail,
  qfaoFeatureToShapeItems,
} from './qfao.mjs';
import { QFAO_PANEL_ROWS, createSpecialUsePanel } from './special-use-panel.mjs';
import {
  OPENAIP_DISCLOSURE_TEXT,
  QFAO_FLOOD_WARNING_TEXT,
  QLD_DISCLAIMER_TEXT,
  QLD_LAYER_VARIABLES,
  applySingleOverlayOn,
  loadOpenaipDisclosureAgreed,
  loadQueenslandLayersState,
  minRadiusValue,
  saveOpenaipDisclosureAgreed,
  saveQueenslandLayersState,
  setQueenslandLayerOn,
  setQueenslandLayerSectionOpen,
  setQueenslandLayerVariable,
} from './layers-state.mjs';
import {
  STATE_BORDERS_SHAPES_SET_ID,
  fetchStateBorders,
  stateBordersToShapeItems,
} from './states.mjs';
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
    // Short on purpose, 9 Dec 2026: the head shows title, blurb
    // and status in a 456 px panel, and a long blurb pushes the
    // OpenAIP switch below the fold. The CASA sentence stays —
    // it is the warning the title-only labels no longer carry.
    blurb:
      'DJI GEO zones across Australia, from a dated DJI FlySafe snapshot. ' +
      'DJI zones are a safety layer, not the law — check CASA before flying.',
    variables: QLD_LAYER_VARIABLES.dji,
  }),
  Object.freeze({
    id: 'openaip',
    title: 'OpenAIP airspace & airfields',
    blurb:
      'OpenAIP community data (CC BY-NC 4.0), snapshot 8 Dec 2026 — community data, not authoritative. ' +
      'Controlled airspace, special-use areas and airfields across Australia. ' +
      'Switching this layer on first shows a disclosure you must agree to.',
    variables: QLD_LAYER_VARIABLES.openaip,
  }),
  Object.freeze({
    id: 'qfao',
    title: 'Flood zones — Queensland floodplain',
    // Queensland-only (9 Dec 2026): the first row in the
    // Queensland state folder, not at the Australia level. The
    // blurb stays short — the full warning below it is the
    // plan's own words (B.4.4), shown in the window beside the
    // data, not inside the collapsible section.
    group: 'queensland',
    // Description sentence added 10 Dec 2026 (Jace): one short
    // line saying what the overlay is, in the official source's
    // own words — ArcGIS REST layer 15 description, re-verified
    // the same day against the QSpatial catalogue abstract:
    // "represents a floodplain area within drainage sub-basins in
    // Queensland... an estimate of areas potentially at threat of
    // inundation by flooding... an initial assessment" for local
    // governments. Counts, snapshot and checked time stay as they
    // were; the full warning below the row is unchanged and stays
    // fully visible (Jace, 10 Dec 2026 — not collapsed).
    blurb:
      'Queensland Floodplain Assessment Overlay (QFAO) — 118 drainage sub-basins, snapshot 9 Dec 2026. ' +
      'A broad estimate, not a survey. ' +
      'It shows floodplain areas within drainage sub-basins — an estimate of land potentially at threat of ' +
      'inundation by riverine flooding, made for local governments as a first assessment.',
    warning: QFAO_FLOOD_WARNING_TEXT,
    variables: QLD_LAYER_VARIABLES.qfao,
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

function describeOpenaipResult({ airspaces, airfields, generatedAt, fetchedAt }) {
  const date = generatedAt ? new Date(generatedAt) : null;
  const snapshot = date
    ? `snapshot ${date.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}`
    : 'snapshot, date unknown';
  return (
    `${airspaces.length} airspaces · ${airfields.length} airfields · ` +
    `OpenAIP community data (CC BY-NC 4.0), ${snapshot} — community data, not authoritative · ` +
    `checked ${formatTime(fetchedAt)}`
  );
}

function describeOpenaipError(error) {
  if (error?.kind === 'network')
    return `Feed unavailable — ${error.message}`;
  if (error?.kind === 'invalid')
    return 'Feed unavailable — OpenAIP snapshot is not the expected airspace/airfield lists.';
  return `Feed unavailable — ${error?.message ?? 'unknown error'}`;
}

function describeQfaoError(error) {
  if (error?.kind === 'network')
    return `Feed unavailable — ${error.message}`;
  if (error?.kind === 'invalid')
    return 'Feed unavailable — QFAO snapshot is not the expected feature list.';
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
  // Label sources in use right now, from the last partition: the
  // labels are split across one source per level group (9 Dec 2026
  // — 1,225 zones do not fit the host's 900-entry cohort cap), so
  // stop / clear / dispose must cover every source, not just
  // `qld-dji`, and a source a band toggle emptied must be cleared
  // so stale labels never linger.
  let labelSourcesUsed = new Set();
  // The draw-port shapes set, made lazily on first use: the app
  // publishes its viewer at window.__godsEyeView.viewer, and the
  // draw port draws the zone polygons through it. When there is no
  // viewer or no draw port, the polygons are skipped and the labels
  // still draw — the layer never fails on the shapes alone.
  let shapesSet = null;
  let shapesUnavailable = false;

  const getShapesSet = () => {
    if (shapesSet || shapesUnavailable || disposed) return shapesSet;
    try {
      const viewer = globalThis.window?.__godsEyeView?.viewer ?? null;
      const port = viewer ? findDraw(viewer) : null;
      if (!port) {
        shapesUnavailable = true;
        return null;
      }
      shapesSet = port.shapes({
        id: DJI_SHAPES_SET_ID,
        clampTo: 'overlay',
        blend: 'translucent',
        pickable: false,
      });
      return shapesSet;
    } catch {
      shapesUnavailable = true;
      return null;
    }
  };

  const applyShapes = (shown) => {
    const set = getShapesSet();
    if (!set) return;
    try {
      set.set(shown.flatMap((zone) => zoneToShapeItems(zone)));
    } catch {
      // A failed shape write must not take the labels down with it.
    }
  };

  const clearShapes = () => {
    if (!shapesSet) return;
    try {
      shapesSet.clear();
    } catch {
      // Clearing is best-effort; dispose below still runs.
    }
  };

  const disposeShapes = () => {
    if (!shapesSet) return;
    try {
      shapesSet.dispose();
    } catch {
      // Disposal is best-effort.
    }
    shapesSet = null;
  };

  const applyVariables = () => {
    if (!lastZones) return;
    const { variables } = getState();
    const min = minRadiusValue(variables.minRadius);
    const shown = lastZones.filter(
      (zone) =>
        zone.radius >= min && djiLevelShown(zone.level, variables),
    );
    // Labels are registered per level group, each source capped
    // at the host's 900-entry cohort (see partitionDjiLabelEntries
    // in dji.mjs) — one `setEntries` for all 1,225 zones would
    // silently drop 325 of them by fixed hash.
    const partitions = partitionDjiLabelEntries(shown, {
      toPosition: (lon, lat, height) => fromDegrees(lon, lat, height),
    });
    const nextSources = new Set();
    for (const { sourceId, entries } of partitions) {
      overlayHost.setEntries(sourceId, entries, {
        cohortLimit: DJI_LABEL_COHORT_LIMIT,
      });
      nextSources.add(sourceId);
      // A source just (re)registered must be visible while the
      // layer is on — setEntries alone does not show a source that
      // stop() hid earlier. While the layer is off, entries may
      // register but must stay hidden.
      if (getState().on) overlayHost.setVisible(sourceId, true);
    }
    for (const oldId of labelSourcesUsed) {
      if (!nextSources.has(oldId)) overlayHost.clearSource(oldId);
    }
    labelSourcesUsed = nextSources;
    applyShapes(shown);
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
      for (const id of labelSourcesUsed) overlayHost.setVisible(id, true);
      setStatus(describeDjiResult(result));
    } catch (error) {
      if (disposed) return;
      lastZones = null;
      for (const id of labelSourcesUsed) overlayHost.clearSource(id);
      labelSourcesUsed = new Set();
      clearShapes();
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
      for (const id of labelSourcesUsed) overlayHost.setVisible(id, false);
      clearShapes();
    },
    refresh,
    variablesChanged() {
      applyVariables();
      armTimer();
    },
    dispose() {
      disposed = true;
      if (timer) clearInterval(timer);
      for (const id of labelSourcesUsed) overlayHost.clearSource(id);
      labelSourcesUsed = new Set();
      disposeShapes();
    },
  };
}

/**
 * Own the OpenAIP layer: read the bundled snapshot, draw, refresh,
 * and stop. Airspace polygons draw through the app's draw port under
 * `qld-openaip-polygons`; labelled airspaces draw as overlay entries
 * under `qld-openaip`; airfields draw as overlay entries under
 * `qld-openaip-airfields`. Turning the layer off hides all three
 * sources without touching any other layer.
 *
 * The disclosure gate: this controller never starts unless the
 * OpenAIP disclosure has been agreed to (remembered in localStorage
 * under `gev:qld-layers:openaip-disclosure-v1`). The window enforces
 * the gate first — the toggle brings the disclosure up, and only an
 * agreement flips the layer on — but `start()` checks again, so a
 * stored switch that says on without an agreement (tampered or old
 * storage) still draws nothing.
 * @param {object} options
 * @param {() => {on: boolean, variables: object}} options.getState
 * @param {(text: string) => void} options.setStatus
 */
/**
 * Own the OpenAIP layer: read the bundled snapshot, draw, refresh,
 * stop. The special-use click panel is placed by the caller through
 * the three `onSpecialPanel*` hooks (see installQueenslandLayers):
 * `onSpecialPanelMount` puts the panel element where it belongs
 * (left stack, under Personal Overlays — or the floating fallback),
 * `onSpecialPanelShown` fits it to the viewport after it opens, and
 * `onSpecialPanelClosed` puts the menu back. The controller never
 * assumes where the panel lives.
 * @param {object} options
 * @param {() => {on: boolean, variables: object}} options.getState
 * @param {(text: string) => void} options.setStatus
 * @param {(element: HTMLElement) => void} [options.onSpecialPanelMount]
 * @param {(element: HTMLElement) => void} [options.onSpecialPanelShown]
 * @param {() => void} [options.onSpecialPanelClosed]
 */
function createOpenaipController({
  getState,
  setStatus,
  onSpecialPanelMount = () => {},
  onSpecialPanelShown = () => {},
  onSpecialPanelClosed = () => {},
}) {
  let timer = null;
  let inflight = false;
  let disposed = false;
  let lastData = null;
  let shapesSet = null;
  let shapesUnavailable = false;

  const getShapesSet = () => {
    if (shapesSet || shapesUnavailable || disposed) return shapesSet;
    try {
      const viewer = globalThis.window?.__godsEyeView?.viewer ?? null;
      const port = viewer ? findDraw(viewer) : null;
      if (!port) {
        shapesUnavailable = true;
        return null;
      }
      shapesSet = port.shapes({
        id: OPENAIP_SHAPES_SET_ID,
        clampTo: 'overlay',
        blend: 'translucent',
        pickable: false,
      });
      return shapesSet;
    } catch {
      shapesUnavailable = true;
      return null;
    }
  };

  const applyShapes = (shown) => {
    const set = getShapesSet();
    if (!set) return;
    try {
      // Stack fix, 8 Dec 2026: the topmost fill set is computed
      // once per snapshot load and cached — the O(n^2) centroid
      // check must not rerun on every variable change. Only the
      // topmost airspaces get the hatch fill; the rest draw
      // outline-only (see `airspaceToShapeItems`).
      if (!applyShapes.topmost || applyShapes.topmost.data !== lastData) {
        applyShapes.topmost = {
          data: lastData,
          ...computeTopmostFills(lastData.airspaces),
        };
      }
      const topmost = applyShapes.topmost;
      set.set(
        shown.flatMap(({ airspace, index }) =>
          airspaceToShapeItems(airspace, index, {
            filled: topmost.filled.has(index),
          }),
        ),
      );
    } catch {
      // A failed shape write must not take the labels down with it.
    }
  };

  const clearShapes = () => {
    if (!shapesSet) return;
    try {
      shapesSet.clear();
    } catch {
      // Clearing is best-effort; dispose below still runs.
    }
  };

  const disposeShapes = () => {
    if (!shapesSet) return;
    try {
      shapesSet.dispose();
    } catch {
      // Disposal is best-effort.
    }
    shapesSet = null;
  };

  // ---- Click-for-detail side panel, 8 Dec 2026 (Jace) ----
  // Clicking a Restricted, Danger or Prohibited area opens a side
  // panel with that area's detail. Only the three red types get a
  // panel; any other airspace never opens one.
  //
  // Two ways a click names an area, in order:
  //   1. A painted label on top — `clickCard` names the overlay
  //      entry the click landed on (`openaip:<index>`).
  //   2. The ground under the click — `event.ground()` to lon/lat,
  //      then `specialUseAtPoint`, the special-use area covering
  //      that point, ranked as the topmost-fill rule ranks them.
  // The ground path is deliberate: the polygons stay
  // `pickable: false`, so no draw-port pick changes for any other
  // layer — a click over a red area reads as empty space to
  // siblings, the same contract as the core app's drone-airspace
  // fills and fire perimeters. A camera drag is not a click
  // (`isTrackingSelectionGesture`), and a click another layer owns
  // never closes the panel.
  //
  // The app modules are imported lazily, inside try/catch, so a
  // failure to load the click plumbing only ever disables the
  // panel — the layer itself still draws. The handler is installed
  // in start() and removed in stop(), so it only ever exists while
  // the layer is on, which itself needs the disclosure agreed to.
  let clickUnsubscribe = null;
  let clickDeps = null;
  let specialPanel = null;

  const showSpecialUse = (airspace) => {
    if (!airspace) return;
    const detail = specialUseDetail(airspace, {
      generatedAt: lastData?.generatedAt ?? null,
    });
    if (!detail) return;
    if (!specialPanel) {
      specialPanel = createSpecialUsePanel({
        onClose: () => onSpecialPanelClosed(),
      });
    }
    if (!specialPanel.element.isConnected) {
      // The caller mounts it — left stack under Personal Overlays,
      // or the floating fallback when there is no stack.
      onSpecialPanelMount(specialPanel.element);
    }
    specialPanel.show(detail);
    // Fit it to the viewport from its measured position, now that
    // it is open and in place.
    onSpecialPanelShown(specialPanel.element);
  };

  const hideSpecialUse = () => {
    specialPanel?.hide();
  };

  const handleGlobeClick = (event) => {
    if (disposed || !lastData) return;
    try {
      const { picking, isTrackingSelectionGesture, toLonLatH } =
        clickDeps ?? {};
      if (!picking || !isTrackingSelectionGesture || !toLonLatH) return;
      if (!isTrackingSelectionGesture(event.gesture)) return;
      // A painted label or card on top takes the click, read once
      // per click so every layer agrees.
      let card = null;
      try {
        card = picking.clickCard(event) ?? null;
      } catch {
        card = null;
      }
      if (card) {
        if (card.sourceId === OPENAIP_OVERLAY_SOURCE_ID) {
          const index = parseOpenaipEntryId(card.entryId);
          const airspace =
            index === null ? null : (lastData.airspaces[index] ?? null);
          if (airspace && isSpecialUseAirspace(airspace)) {
            showSpecialUse(airspace);
          } else {
            // One of our own non-special labels: a deliberate click
            // on a different airspace, so the panel closes.
            hideSpecialUse();
          }
        }
        // Another layer's card takes the click; the panel is left
        // as it is.
        return;
      }
      // Otherwise the ground under the click.
      let ground = null;
      try {
        ground = typeof event.ground === 'function' ? event.ground() : null;
      } catch {
        ground = null;
      }
      if (!ground) {
        hideSpecialUse();
        return;
      }
      let lonLat = null;
      try {
        lonLat = toLonLatH(ground);
      } catch {
        lonLat = null;
      }
      if (
        !lonLat ||
        !Number.isFinite(lonLat.lon) ||
        !Number.isFinite(lonLat.lat)
      ) {
        hideSpecialUse();
        return;
      }
      const hit = specialUseAtPoint(
        lonLat.lon,
        lonLat.lat,
        lastData.airspaces,
      );
      if (hit) {
        showSpecialUse(hit.airspace);
        return;
      }
      // Ground no special-use area covers: close the panel, unless
      // another layer owns what was picked there.
      let picked = null;
      try {
        picked = event.topHit ?? null;
      } catch {
        picked = null;
      }
      if (picked) {
        let pickId = null;
        try {
          pickId = picking.resolvePickId(picked);
        } catch {
          pickId = null;
        }
        if (pickId && picking.isOwnedByOtherLayer('qld-openaip', pickId))
          return;
      }
      hideSpecialUse();
    } catch {
      // A broken click handler must never break picking for other
      // layers.
    }
  };

  const installClickHandler = async () => {
    if (clickUnsubscribe || disposed) return;
    try {
      const [dispatcher, picking, gesture, ellipsoid] = await Promise.all([
        import('../../src/input/dispatcher.js'),
        import('../../src/data/pickRegistry.js'),
        import('../../src/data/trackingClickGesture.js'),
        import('../../src/geo/ellipsoid.js'),
      ]);
      if (disposed || clickUnsubscribe) return;
      const viewer = globalThis.window?.__godsEyeView?.viewer ?? null;
      if (!viewer || typeof dispatcher.inputFor !== 'function') return;
      clickDeps = {
        picking,
        isTrackingSelectionGesture: gesture.isTrackingSelectionGesture,
        toLonLatH: ellipsoid.toLonLatH,
      };
      clickUnsubscribe = dispatcher.inputFor(viewer).onClick(handleGlobeClick);
    } catch {
      // Click-to-detail stays off; the layer still works.
      clickDeps = null;
    }
  };

  const removeClickHandler = () => {
    try {
      clickUnsubscribe?.();
    } catch {
      // Removal is best-effort.
    }
    clickUnsubscribe = null;
  };

  const applyVariables = () => {
    if (!lastData) return;
    const { variables } = getState();
    // Per-colour, per-height toggles (8 Dec 2026, Jace): each
    // non-special airspace answers to its own altitude-band toggle,
    // each special-use area to its own type toggle — see
    // `openaipAirspaceShown` in openaip.mjs. The old coarse
    // showControlled / showSpecialUse / showClassG variables are
    // gone (superseded 8 Dec 2026); nothing filters on them.
    const shown = [];
    lastData.airspaces.forEach((airspace, index) => {
      if (openaipAirspaceShown(airspace, variables))
        shown.push({ airspace, index });
    });
    overlayHost.setEntries(
      OPENAIP_OVERLAY_SOURCE_ID,
      shown
        .filter(({ airspace }) => airspaceLabelled(airspace))
        .map(({ airspace, index }) =>
          airspaceToOverlayEntry(airspace, index, {
            toPosition: (lon, lat, height) => fromDegrees(lon, lat, height),
          }),
        )
        .filter(Boolean),
      // Cohort cap (8 Dec 2026): the host's 256-entry default would
      // silently drop 559 of our 815 labels by fixed hash — see
      // OPENAIP_LABEL_COHORT_LIMIT in openaip.mjs.
      { cohortLimit: OPENAIP_LABEL_COHORT_LIMIT },
    );
    applyShapes(shown);
    // Airfields and heliports have separate visible toggles
    // (8 Dec 2026, Jace); majorAirfieldsOnly still narrows both
    // lists to the major types when it is on.
    const majorOnly = variables.majorAirfieldsOnly === true;
    const fields = [];
    lastData.airfields.forEach((field, index) => {
      if (!openaipAirfieldShown(field, variables)) return;
      if (majorOnly && !OPENAIP_MAJOR_AIRFIELD_TYPES.includes(field.type))
        return;
      fields.push({ field, index });
    });
    if (variables.showAirfields !== false || variables.showHeliports !== false) {
      overlayHost.setEntries(
        OPENAIP_AIRFIELDS_SOURCE_ID,
        fields.map(({ field, index }) =>
          airfieldToOverlayEntry(field, index, {
            toPosition: (lon, lat, height) => fromDegrees(lon, lat, height),
          }),
        ),
      );
      overlayHost.setVisible(OPENAIP_AIRFIELDS_SOURCE_ID, true);
    } else {
      overlayHost.clearSource(OPENAIP_AIRFIELDS_SOURCE_ID);
    }
  };

  const refresh = async () => {
    if (inflight || disposed) return;
    inflight = true;
    setStatus('Loading OpenAIP airspace…');
    try {
      const result = await fetchOpenaipData();
      if (disposed) return;
      lastData = result;
      applyVariables();
      overlayHost.setVisible(OPENAIP_OVERLAY_SOURCE_ID, true);
      setStatus(describeOpenaipResult(result));
    } catch (error) {
      if (disposed) return;
      lastData = null;
      overlayHost.clearSource(OPENAIP_OVERLAY_SOURCE_ID);
      overlayHost.clearSource(OPENAIP_AIRFIELDS_SOURCE_ID);
      clearShapes();
      setStatus(describeOpenaipError(error));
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
      timer = setInterval(refresh, OPENAIP_REFRESH_MS);
  };

  return {
    start() {
      // Disclosure gate, enforced here as well as in the window.
      if (!loadOpenaipDisclosureAgreed()) return;
      armTimer();
      refresh();
      // Click-for-detail only ever exists while the layer is on.
      installClickHandler();
    },
    stop() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      removeClickHandler();
      hideSpecialUse();
      overlayHost.setVisible(OPENAIP_OVERLAY_SOURCE_ID, false);
      overlayHost.setVisible(OPENAIP_AIRFIELDS_SOURCE_ID, false);
      clearShapes();
    },
    refresh,
    variablesChanged() {
      applyVariables();
      armTimer();
    },
    dispose() {
      disposed = true;
      if (timer) clearInterval(timer);
      removeClickHandler();
      // Hide first so the menu is put back before the element goes.
      hideSpecialUse();
      specialPanel?.destroy();
      specialPanel = null;
      overlayHost.clearSource(OPENAIP_OVERLAY_SOURCE_ID);
      overlayHost.clearSource(OPENAIP_AIRFIELDS_SOURCE_ID);
      disposeShapes();
    },
  };
}

/**
 * Own the QFAO flood layer: read the bundled snapshot, draw,
 * refresh, and stop. Floodplain polygons draw through the app's
 * draw port under `qld-qfao-polygons`, one shape item per ring —
 * no labels (the design specifies polygons plus the sub-basin
 * name on click; 118 labels the design never asked for are not
 * added). Turning the layer off clears the shapes without
 * touching any other layer. No disclosure gate: QFAO is
 * authoritative Queensland Government data under CC BY 4.0, not
 * community data — the main disclaimer plus the flood warning in
 * the window is the gate.
 *
 * Click-for-detail follows the OpenAIP pattern, with the same
 * three `onSpecialPanel*` hooks from the caller (see
 * installQueenslandLayers): the panel mounts in the left stack
 * under Personal Overlays, or the floating fallback. The panel
 * itself is the shared click panel with the flood rows and the
 * flood-blue tone (`QFAO_PANEL_ROWS`, `tone: 'flood'`), showing
 * the sub-basin name, number, mapping version and currency date,
 * the short-form broad-estimate warning, and the FloodCheck link.
 * @param {object} options
 * @param {() => {on: boolean, variables: object}} options.getState
 * @param {(text: string) => void} options.setStatus
 * @param {(element: HTMLElement) => void} [options.onSpecialPanelMount]
 * @param {(element: HTMLElement) => void} [options.onSpecialPanelShown]
 * @param {() => void} [options.onSpecialPanelClosed]
 */
function createQfaoController({
  getState,
  setStatus,
  onSpecialPanelMount = () => {},
  onSpecialPanelShown = () => {},
  onSpecialPanelClosed = () => {},
}) {
  let timer = null;
  let inflight = false;
  let disposed = false;
  let lastData = null;
  let shapesSet = null;
  let shapesUnavailable = false;

  const getShapesSet = () => {
    if (shapesSet || shapesUnavailable || disposed) return shapesSet;
    try {
      const viewer = globalThis.window?.__godsEyeView?.viewer ?? null;
      const port = viewer ? findDraw(viewer) : null;
      if (!port) {
        shapesUnavailable = true;
        return null;
      }
      shapesSet = port.shapes({
        id: QFAO_SHAPES_SET_ID,
        clampTo: 'overlay',
        blend: 'translucent',
        pickable: false,
      });
      return shapesSet;
    } catch {
      shapesUnavailable = true;
      return null;
    }
  };

  const applyShapes = (features) => {
    const set = getShapesSet();
    if (!set) return;
    try {
      set.set(
        features.flatMap((feature, index) =>
          qfaoFeatureToShapeItems(feature, index),
        ),
      );
    } catch {
      // A failed shape write must not take the status line down with it.
    }
  };

  const clearShapes = () => {
    if (!shapesSet) return;
    try {
      shapesSet.clear();
    } catch {
      // Clearing is best-effort; dispose below still runs.
    }
  };

  const disposeShapes = () => {
    if (!shapesSet) return;
    try {
      shapesSet.dispose();
    } catch {
      // Disposal is best-effort.
    }
    shapesSet = null;
  };

  // ---- Click-for-detail side panel, 9 Dec 2026 ----
  // Clicking a floodplain polygon opens the shared click panel
  // with that sub-basin's detail. The click path is the OpenAIP
  // one: a painted label or card on top takes the click first
  // (flood has no labels, so a card here is always another
  // layer's — and the panel is left as it is), otherwise the
  // ground under the click, then `qfaoAtPoint`, the sub-basin
  // covering that point. The polygons stay `pickable: false`, so
  // no draw-port pick changes for any other layer. A camera drag
  // is not a click (`isTrackingSelectionGesture`), and a click
  // another layer owns never closes the panel.
  //
  // The app modules are imported lazily, inside try/catch, so a
  // failure to load the click plumbing only ever disables the
  // panel — the layer itself still draws. The handler is installed
  // in start() and removed in stop(), so it only ever exists while
  // the layer is on.
  let clickUnsubscribe = null;
  let clickDeps = null;
  let floodPanel = null;

  const showFloodDetail = (feature) => {
    if (!feature) return;
    const detail = qfaoClickDetail(feature, {
      generatedAt: lastData?.generatedAt ?? null,
    });
    if (!detail) return;
    if (!floodPanel) {
      floodPanel = createSpecialUsePanel({
        rows: QFAO_PANEL_ROWS,
        tone: 'flood',
        ariaLabel: 'Floodplain detail',
        onClose: () => onSpecialPanelClosed(),
      });
    }
    if (!floodPanel.element.isConnected) {
      // The caller mounts it — left stack under Personal Overlays,
      // or the floating fallback when there is no stack.
      onSpecialPanelMount(floodPanel.element);
    }
    floodPanel.show(detail);
    // Fit it to the viewport from its measured position, now that
    // it is open and in place.
    onSpecialPanelShown(floodPanel.element);
  };

  const hideFloodDetail = () => {
    floodPanel?.hide();
  };

  const handleGlobeClick = (event) => {
    if (disposed || !lastData) return;
    try {
      const { picking, isTrackingSelectionGesture, toLonLatH } =
        clickDeps ?? {};
      if (!picking || !isTrackingSelectionGesture || !toLonLatH) return;
      if (!isTrackingSelectionGesture(event.gesture)) return;
      // A painted label or card on top takes the click, read once
      // per click so every layer agrees. Flood draws no labels, so
      // a card here is always another layer's — leave the panel
      // as it is.
      let card = null;
      try {
        card = picking.clickCard(event) ?? null;
      } catch {
        card = null;
      }
      if (card) return;
      // Otherwise the ground under the click.
      let ground = null;
      try {
        ground = typeof event.ground === 'function' ? event.ground() : null;
      } catch {
        ground = null;
      }
      if (!ground) {
        hideFloodDetail();
        return;
      }
      let lonLat = null;
      try {
        lonLat = toLonLatH(ground);
      } catch {
        lonLat = null;
      }
      if (
        !lonLat ||
        !Number.isFinite(lonLat.lon) ||
        !Number.isFinite(lonLat.lat)
      ) {
        hideFloodDetail();
        return;
      }
      const hit = qfaoAtPoint(lonLat.lon, lonLat.lat, lastData.features);
      if (hit) {
        showFloodDetail(hit.feature);
        return;
      }
      // Ground no sub-basin covers: close the panel, unless
      // another layer owns what was picked there.
      let picked = null;
      try {
        picked = event.topHit ?? null;
      } catch {
        picked = null;
      }
      if (picked) {
        let pickId = null;
        try {
          pickId = picking.resolvePickId(picked);
        } catch {
          pickId = null;
        }
        if (pickId && picking.isOwnedByOtherLayer('qld-qfao', pickId))
          return;
      }
      hideFloodDetail();
    } catch {
      // A broken click handler must never break picking for other
      // layers.
    }
  };

  const installClickHandler = async () => {
    if (clickUnsubscribe || disposed) return;
    try {
      const [dispatcher, picking, gesture, ellipsoid] = await Promise.all([
        import('../../src/input/dispatcher.js'),
        import('../../src/data/pickRegistry.js'),
        import('../../src/data/trackingClickGesture.js'),
        import('../../src/geo/ellipsoid.js'),
      ]);
      if (disposed || clickUnsubscribe) return;
      const viewer = globalThis.window?.__godsEyeView?.viewer ?? null;
      if (!viewer || typeof dispatcher.inputFor !== 'function') return;
      clickDeps = {
        picking,
        isTrackingSelectionGesture: gesture.isTrackingSelectionGesture,
        toLonLatH: ellipsoid.toLonLatH,
      };
      clickUnsubscribe = dispatcher.inputFor(viewer).onClick(handleGlobeClick);
    } catch {
      // Click-to-detail stays off; the layer still works.
      clickDeps = null;
    }
  };

  const removeClickHandler = () => {
    try {
      clickUnsubscribe?.();
    } catch {
      // Removal is best-effort.
    }
    clickUnsubscribe = null;
  };

  const applyVariables = () => {
    // Flood has no band toggles — one polygon set, one toggle — so
    // there is nothing to filter on; the whole snapshot draws.
    if (!lastData) return;
    applyShapes(lastData.features);
  };

  const refresh = async () => {
    if (inflight || disposed) return;
    inflight = true;
    setStatus('Loading QFAO floodplain…');
    try {
      const result = await fetchQfaoData();
      if (disposed) return;
      lastData = result;
      applyVariables();
      setStatus(describeQfaoResult(result));
    } catch (error) {
      if (disposed) return;
      lastData = null;
      clearShapes();
      setStatus(describeQfaoError(error));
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
      timer = setInterval(refresh, QFAO_REFRESH_MS);
  };

  return {
    start() {
      armTimer();
      refresh();
      // Click-for-detail only ever exists while the layer is on.
      installClickHandler();
    },
    stop() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      removeClickHandler();
      hideFloodDetail();
      clearShapes();
    },
    refresh,
    variablesChanged() {
      applyVariables();
      armTimer();
    },
    dispose() {
      disposed = true;
      if (timer) clearInterval(timer);
      removeClickHandler();
      // Hide first so the menu is put back before the element goes.
      hideFloodDetail();
      floodPanel?.destroy();
      floodPanel = null;
      disposeShapes();
    },
  };
}

let installed = null;

/**
 * Own the state borders: show the outline of every state folder
 * that is open in the Personal Overlays window (10 Dec 2026,
 * Jace — clicking a state should show its border edges, so the
 * border cutoff is visible). The snapshot loads lazily on first
 * use from `states-snapshot.json` (Natural Earth 10m admin-1,
 * public domain) and is cached; borders draw through the app's
 * draw port under `qld-state-borders`, one outline-only item per
 * ring, no fill, `pickable: false` — a separate shapes set from
 * every layer, so a border cannot disturb a layer (or be
 * disturbed by one). The border is not a layer: no toggle, no
 * status line, never in the one-layer-at-a-time rule.
 *
 * Failure is silent on the globe and loud in the console: if the
 * snapshot cannot be fetched or the draw port is absent, borders
 * simply do not show (`console.warn`), and the layers carry on.
 * The panel root carries `data-state-borders` (the open state
 * names) and `data-state-border-items` (how many outline items
 * are drawn) so a browser verify can read the state off the DOM.
 * @param {object} options
 * @param {() => HTMLElement | null | undefined} options.getPanelRoot
 */
function createStateBordersController({ getPanelRoot }) {
  let disposed = false;
  let shapesSet = null;
  let shapesUnavailable = false;
  let features = null;
  let loadFailed = false;
  let loadPromise = null;
  let openNames = [];

  const getShapesSet = () => {
    if (shapesSet || shapesUnavailable || disposed) return shapesSet;
    try {
      const viewer = globalThis.window?.__godsEyeView?.viewer ?? null;
      const port = viewer ? findDraw(viewer) : null;
      if (!port) {
        shapesUnavailable = true;
        return null;
      }
      shapesSet = port.shapes({
        id: STATE_BORDERS_SHAPES_SET_ID,
        clampTo: 'overlay',
        pickable: false,
      });
      return shapesSet;
    } catch {
      shapesUnavailable = true;
      return null;
    }
  };

  const writeDataset = (itemCount) => {
    const root = getPanelRoot?.();
    if (!root?.dataset) return;
    root.dataset.stateBorders = openNames.join(',');
    root.dataset.stateBorderItems = String(itemCount);
  };

  const loadFeatures = () => {
    if (features) return Promise.resolve(features);
    if (loadFailed) return Promise.resolve(null);
    if (!loadPromise) {
      loadPromise = fetchStateBorders()
        .then((loaded) => {
          features = loaded;
          return features;
        })
        .catch((error) => {
          loadFailed = true;
          console.warn(
            '[queensland-layers] state borders unavailable:',
            error?.message ?? error,
          );
          return null;
        });
    }
    return loadPromise;
  };

  const applyBorders = async (names) => {
    openNames = [...names];
    if (disposed) return;
    if (openNames.length === 0) {
      try {
        shapesSet?.clear();
      } catch {
        // Clearing is best-effort; dispose below still runs.
      }
      writeDataset(0);
      return;
    }
    const loaded = await loadFeatures();
    if (disposed) return;
    const set = getShapesSet();
    if (!loaded || !set) {
      writeDataset(0);
      return;
    }
    let items;
    try {
      // fetchStateBorders returns the parsed snapshot object, not
      // the feature list — the features live under `.features`.
      items = stateBordersToShapeItems(loaded.features, openNames);
      set.set(items);
    } catch {
      writeDataset(0);
      return;
    }
    writeDataset(items.length);
  };

  return {
    applyBorders,
    dispose() {
      disposed = true;
      openNames = [];
      try {
        shapesSet?.dispose();
      } catch {
        // Disposal is best-effort.
      }
      shapesSet = null;
    },
  };
}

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

  // The special-use detail panel lives in the left stack, directly
  // underneath Personal Overlays (9 Dec 2026, Jace) — never over the
  // app's right data panel. While it is open the menu folds away so
  // the detail has room at any viewport; closing the detail puts the
  // menu back exactly as it was. The fold happens on every show, not
  // just the first mount: the menu's state when the detail opens is
  // what gets restored when it closes.
  let specialPanelMenuWasOpen = false;
  const mountSpecialPanel = (element) => {
    const stack = document.getElementById('left-panel-stack');
    if (stack && windowHandle?.element?.isConnected) {
      element.classList.remove('qld-special-panel--floating');
      windowHandle.element.after(element);
      return;
    }
    // No stack (standalone fallback): floating on the LEFT, centred.
    element.classList.add('qld-special-panel--floating');
    document.body.append(element);
  };
  const showSpecialPanel = (element) => {
    if (windowHandle?.element?.isConnected) {
      specialPanelMenuWasOpen = !windowHandle.element.classList.contains(
        'collapsed',
      );
      if (specialPanelMenuWasOpen) windowHandle.close();
    }
    if (!element.isConnected || element.hidden) return;
    const top = Math.round(element.getBoundingClientRect().top);
    element.style.maxHeight = `${Math.max(160, window.innerHeight - top - 16)}px`;
  };
  const closeSpecialPanel = () => {
    if (specialPanelMenuWasOpen) {
      specialPanelMenuWasOpen = false;
      windowHandle?.open();
    }
  };

  const persist = () => saveQueenslandLayersState(state);

  const setStatus = (id, text) => windowHandle?.setStatus(id, text);

  const dji = createDjiController({
    getState: () => state.layers.dji,
    setStatus: (text) => setStatus('dji', text),
  });
  controllers.set('dji', dji);

  const openaip = createOpenaipController({
    getState: () => state.layers.openaip,
    setStatus: (text) => setStatus('openaip', text),
    onSpecialPanelMount: mountSpecialPanel,
    onSpecialPanelShown: showSpecialPanel,
    onSpecialPanelClosed: closeSpecialPanel,
  });
  controllers.set('openaip', openaip);

  const qfao = createQfaoController({
    getState: () => state.layers.qfao,
    setStatus: (text) => setStatus('qfao', text),
    onSpecialPanelMount: mountSpecialPanel,
    onSpecialPanelShown: showSpecialPanel,
    onSpecialPanelClosed: closeSpecialPanel,
  });
  controllers.set('qfao', qfao);

  // State borders (10 Dec 2026, Jace): not a layer, so not in the
  // controllers map — its own controller, disposed with the rest.
  // State folders start closed on every load, so nothing is open
  // at install; a border appears only when its folder is clicked
  // open. Several folders can be open at once — borders are not a
  // layer, so the one-layer-at-a-time rule never applies here.
  const openStates = new Set();
  const stateBorders = createStateBordersController({
    getPanelRoot: () => windowHandle?.element ?? null,
  });

  const applyLayer = (id) => {
    const controller = controllers.get(id);
    if (!controller) return;
    // The OpenAIP layer never starts without its disclosure agreed
    // to — even if stored state says it is on.
    if (id === 'openaip' && !loadOpenaipDisclosureAgreed()) {
      controller.stop();
      return;
    }
    if (state.layers[id]?.on) controller.start();
    else controller.stop();
  };

  windowHandle = createQueenslandLayersWindow({
    layers: QUEENSLAND_LAYERS,
    state,
    onToggle(id, on) {
      // Defence in depth for the disclosure gate: the window only
      // reports an OpenAIP switch-on after the user has agreed, but
      // a switch-on without an agreement is refused here too.
      if (id === 'openaip' && on === true && !loadOpenaipDisclosureAgreed())
        return;
      const before = state;
      state = setQueenslandLayerOn(state, id, on);
      // One layer at a time, always — 9 Dec 2026 (Jace): the
      // "Compare two layers" switch is gone, so switching one layer
      // on switches every other layer off (state via the shared
      // helper, controller and the window toggle, so nothing is
      // left half on). There is no opt-in to show two together
      // anymore.
      if (on === true) {
        state = applySingleOverlayOn(state, id);
        for (const other of QUEENSLAND_LAYERS) {
          if (other.id === id) continue;
          if (before.layers[other.id]?.on) {
            controllers.get(other.id)?.stop();
            windowHandle?.setToggle(other.id, false);
          }
        }
      }
      persist();
      applyLayer(id);
    },
    onVariableChange(id, key, value) {
      state = setQueenslandLayerVariable(state, id, key, value);
      persist();
      controllers.get(id)?.variablesChanged();
    },
    // Collapsible sections, 9 Dec 2026 (Jace): clicking a layer's
    // header pulls its toggles down or rolls them back up; which
    // sections are open is remembered with the rest of the state.
    onSectionChange(id, open) {
      state = setQueenslandLayerSectionOpen(state, id, open);
      persist();
    },
    // State borders (10 Dec 2026, Jace): opening a state folder
    // shows its border outline on the globe; closing it hides the
    // border again. The window owns the folder toggle; this owns
    // which borders are showing.
    onStateChange(name, open) {
      if (open) openStates.add(name);
      else openStates.delete(name);
      stateBorders.applyBorders([...openStates]);
    },
    onRefresh(id) {
      controllers.get(id)?.refresh();
    },
    // The disclaimer is the first thing in the window and gates the
    // layer rows until it is accepted — every time the window is
    // opened, 10 Dec 2026 (Jace). Acceptance is kept in memory
    // only, never stored, so there is no accepted flag to pass in
    // and no callback to remember it by.
    disclaimerText: QLD_DISCLAIMER_TEXT,
    // The OpenAIP disclosure gate: flipping the OpenAIP toggle on
    // brings this disclosure up; only agreeing to it lets the layer
    // switch on. The agreement is remembered in localStorage, so it
    // is asked once. Agreeing is not Jace's go-ahead for real use —
    // the layer ships disabled, and enabling it for real use still
    // needs his say-so.
    layerGates: {
      openaip: {
        text: OPENAIP_DISCLOSURE_TEXT,
        agreed: loadOpenaipDisclosureAgreed(),
        onAgreed() {
          saveOpenaipDisclosureAgreed(true);
        },
      },
    },
    // One layer at a time, always — 9 Dec 2026 (Jace): the compare
    // switch is gone, checkbox and behaviour both. Switching one
    // layer on switches the other off, with no opt-in to show two.
  });

  // Mount the panel in the app's own left panel stack (8 Dec 2026,
  // Jace): Personal Overlays sits alongside the app's DATA LAYERS,
  // UTILITIES, AUTHORING and VISUAL, and the app's rail publishes it
  // there automatically. The stack is rendered by the app shell
  // before this pack is imported (main.js imports the pack after
  // `app.start()`), so it is normally there already; wait briefly
  // for it if not, and fall back to the old standalone spot — lifted
  // a little higher than it used to sit — with its button, if the
  // stack never shows. No core app file is touched: this is the pack
  // appending its own element into the stack, the same way the app
  // itself appends `#pp-toggles` there.
  let fallbackButton = null;
  let tornDown = false;
  const mountPanel = () => {
    const stack = document.getElementById('left-panel-stack');
    if (stack) {
      stack.append(windowHandle.element);
      return true;
    }
    return false;
  };
  if (!mountPanel()) {
    let waitedMs = 0;
    const mountTimer = setInterval(() => {
      waitedMs += 250;
      // Uninstalled while waiting: stop, mount nothing.
      if (tornDown) {
        clearInterval(mountTimer);
        return;
      }
      if (mountPanel() || waitedMs >= 10000) {
        clearInterval(mountTimer);
        if (waitedMs >= 10000 && !document.getElementById('left-panel-stack')) {
          console.warn(
            '[queensland-layers] left panel stack never appeared; mounting Personal Overlays standalone',
          );
          windowHandle.element.classList.add('qld-personal-overlays--standalone');
          fallbackButton = createQueenslandLayersButton({
            onClick() {
              windowHandle.open();
            },
          });
          document.body.append(fallbackButton, windowHandle.element);
        }
      }
    }, 250);
  }

  // Everything OFF at load, 10 Dec 2026 (Jace): fresh load and
  // stored state alike. The loader already ignores a stored `on`
  // (see loadQueenslandLayersState), but this normalises the
  // install explicitly — state and window toggle — so the install
  // starts clean whatever storage held, including a stored
  // `compare: true` from before the compare switch was removed
  // (9 Dec 2026): with no compare state left, every layer goes
  // off whatever the old flag said. Nothing auto-loads at startup;
  // the user switches on what they want.
  {
    for (const layer of QUEENSLAND_LAYERS) {
      if (!state.layers[layer.id]?.on) continue;
      state = setQueenslandLayerOn(state, layer.id, false);
      windowHandle.setToggle(layer.id, false);
    }
    persist();
  }

  for (const layer of QUEENSLAND_LAYERS) applyLayer(layer.id);
  if (!hadStoredState) windowHandle.open();

  installed = {
    uninstall() {
      tornDown = true;
      for (const controller of controllers.values()) controller.dispose();
      stateBorders.dispose();
      windowHandle.destroy();
      fallbackButton?.remove();
      fallbackButton = null;
      installed = null;
    },
  };
  return installed;
}

/** Remove the pack at runtime (same effect as deleting the folder). */
export function uninstallQueenslandLayers() {
  installed?.uninstall();
}
