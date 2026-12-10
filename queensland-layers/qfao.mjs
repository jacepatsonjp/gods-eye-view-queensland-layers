/**
 * Queensland Floodplain Assessment Overlay (QFAO) — statewide
 * floodplain extent, 118 drainage sub-basins.
 *
 * The data is the Queensland Government's own floodplain
 * assessment overlay, pulled once by `fetch-qfao-snapshot.mjs`
 * from the Queensland Government ArcGIS REST FeatureServer
 * (Boundaries / AdminBoundariesFramework, layer 15) and shipped
 * as a dated snapshot (`qfao-snapshot.json`) beside this module.
 * Licence CC BY 4.0, attribution © State of Queensland 2025.
 * Publication 2013-10-17; currency 2012-04-04 to 2013-10-17; the
 * project is closed and the data will never update, so the layer
 * is a dated snapshot, never presented as live.
 *
 * What it is: a first-pass screen — "am I in a floodplain area at
 * all?" It does not show flood depth, how often flooding happens,
 * or how likely it is, and it is not intended to predict riverine
 * flooding for specific land parcels. The click panel says so in
 * full; the layer blurb and the window warning say so too.
 *
 * How the polygons draw: each sub-basin's rings draw verbatim
 * through the app's draw port (`findDraw` on the viewer the app
 * publishes at `window.__godsEyeView.viewer`), one shape item per
 * ring — the same pattern the OpenAIP layer uses, so a
 * MultiPolygon (72 of the 118 features) or a hole ring (408 of
 * the 919 rings) is never silently dropped: every ring is its own
 * item. Fill is a deep flood blue at 0.35 alpha, outline the same
 * blue at 0.9, so the ground shows through and the area reads as
 * shaded, as the DJI layer does in DJI's colours. When the app
 * publishes no viewer (or the draw port is absent), the polygons
 * are skipped and the layer reports the snapshot as loaded — the
 * layer never fails because the shapes could not be drawn.
 *
 * Labels: none, deliberately. The design specifies polygons plus
 * the sub-basin name on click; the layer does not add 118 labels
 * the design never asked for. The name comes from the click.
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

/** The bundled snapshot, resolved against this module. */
export const QFAO_SNAPSHOT_URL = new URL(
  './qfao-snapshot.json',
  import.meta.url,
).toString();
/** Re-read the snapshot every 15 minutes, on the same cadence as the other layers. */
export const QFAO_REFRESH_MS = 15 * 60 * 1000;

/** The draw-port set id this layer's polygons draw under. */
export const QFAO_SHAPES_SET_ID = 'qld-qfao-polygons';

/**
 * Flood blue, confirmed at build time 9 Dec 2026 against the
 * OpenAIP palette so the two layers read differently: OpenAIP's
 * blues are the cyan #00ACC1 (GND–1,000 FT band), the mid blue
 * #1E88E5 (1,000–2,500 FT band) and the airfield blue #0288D1,
 * with teal #00897B for heliports. #1565C0 is a deeper blue than
 * all three — darker than #1E88E5 and #0288D1, and nowhere near
 * the cyan or the teal — so a flood fill never reads as an
 * airspace band or an airfield. The ArcGIS service's own default
 * renderer draws this layer pale green ([216, 250, 210]) — that is
 * the publisher's viewer default, not our layer colour, and it is
 * not adopted: the plan specifies translucent blue, and blue is
 * what reads as water on this globe.
 */
export const QFAO_COLOR = '#1565C0';

/**
 * How the floodplain polygons fill: the flood blue at this alpha,
 * so the ground shows through and the area reads as shaded, as
 * the DJI layer does in DJI's colours. The outline is the same
 * blue, nearly opaque, so the floodplain edge stays readable at
 * any zoom.
 */
export const QFAO_FILL_ALPHA = 0.35;
export const QFAO_OUTLINE_ALPHA = 0.9;

/** FloodCheck Queensland — the official view, linked from the click panel. */
export const QFAO_FLOODCHECK_URL =
  'https://floodcheck.information.qld.gov.au';

/** @typedef {'network'|'http'|'invalid'} QfaoFeedErrorKind */

/** The snapshot could not be read, with a machine-readable reason. */
export class QfaoFeedError extends Error {
  /**
   * @param {QfaoFeedErrorKind} kind
   * @param {string} message
   */
  constructor(kind, message) {
    super(message);
    this.name = 'QfaoFeedError';
    this.kind = kind;
  }
}

/**
 * One QFAO sub-basin, as the globe needs it.
 * @typedef {object} QfaoFeature
 * @property {number|null} objectid Row identifier.
 * @property {string|null} sub_name Sub-basin name, e.g. `Kolan River`.
 * @property {string|null} sub_number Sub-basin number.
 * @property {string|null} qra_supply QRA supply phase ("Phase 1"/"Phase 2"/"Phase 3") — carried, not displayed.
 * @property {string|null} sub_name2 Second sub-basin name (the name with "SB" appended) — carried, not displayed.
 * @property {string|null} version Mapping version for that sub-basin.
 * @property {number|null} currency Currency date for that sub-basin, epoch milliseconds.
 * @property {Array<Array<Array<[number, number]>>>} polygons Polygons, each an array of rings, first ring outer, the rest holes.
 */

const asFiniteNumber = (value) => {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/**
 * Turn one snapshot feature into a record, or null when it has no
 * usable polygon. A ring must have at least four points (three
 * distinct corners plus the closing repeat of the first); a bad
 * ring is dropped, not fixed up. Polygons stay grouped — first
 * ring outer, the rest holes — so the click test can honour the
 * holes instead of treating them as land.
 * @param {unknown} raw
 * @returns {QfaoFeature|null}
 */
export function parseQfaoFeature(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const polygonsRaw = Array.isArray(raw.polygons) ? raw.polygons : [];
  const polygons = [];
  for (const polygon of polygonsRaw) {
    if (!Array.isArray(polygon)) continue;
    const keptRings = [];
    for (const ring of polygon) {
      if (!Array.isArray(ring)) continue;
      const points = [];
      for (const point of ring) {
        if (!Array.isArray(point)) continue;
        const pointLon = asFiniteNumber(point[0]);
        const pointLat = asFiniteNumber(point[1]);
        if (pointLon === null || pointLat === null) continue;
        if (pointLat < -90 || pointLat > 90 || pointLon < -180 || pointLon > 180)
          continue;
        points.push([pointLon, pointLat]);
      }
      const distinct = new Set(points.map(([x, y]) => `${x},${y}`));
      if (points.length >= 4 && distinct.size >= 3) keptRings.push(points);
    }
    if (keptRings.length > 0) polygons.push(keptRings);
  }
  if (polygons.length === 0) return null;
  return {
    objectid: asFiniteNumber(raw.objectid),
    sub_name:
      typeof raw.sub_name === 'string' && raw.sub_name.trim()
        ? raw.sub_name.trim()
        : null,
    sub_number:
      typeof raw.sub_number === 'string' && raw.sub_number.trim()
        ? raw.sub_number.trim()
        : null,
    qra_supply:
      typeof raw.qra_supply === 'string' ? raw.qra_supply : null,
    sub_name2: typeof raw.sub_name2 === 'string' ? raw.sub_name2 : null,
    version: typeof raw.version === 'string' ? raw.version : null,
    currency: asFiniteNumber(raw.currency),
    polygons,
  };
}

/**
 * Parse a whole snapshot document. Never throws on bad shapes:
 * unusable features are counted in `skipped` and the rest still
 * render.
 * @param {unknown} doc
 * @returns {{features: QfaoFeature[], skipped: number, generatedAt: string|null}}
 */
export function parseQfaoSnapshot(doc) {
  const rawFeatures = Array.isArray(doc?.features) ? doc.features : [];
  const features = [];
  let skipped = 0;
  for (const raw of rawFeatures) {
    const feature = parseQfaoFeature(raw);
    if (feature) features.push(feature);
    else skipped += 1;
  }
  const generatedAt =
    typeof doc?.generatedAt === 'string' && doc.generatedAt.trim()
      ? doc.generatedAt.trim()
      : null;
  return { features, skipped, generatedAt };
}

/** Format a currency epoch-ms value as `4 Apr 2012`, or `unknown`. */
export function formatQfaoCurrency(currency) {
  if (currency === null || currency === undefined) return 'unknown';
  const date = new Date(currency);
  if (Number.isNaN(date.getTime())) return 'unknown';
  return date.toLocaleDateString('en-AU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

const formatQfaoTime = (date) =>
  date.toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit' });

/**
 * The flood layer's status line, from the fetch result. The count
 * is counted from the snapshot file (features.length), never typed
 * from the design doc; the snapshot date comes from the file's own
 * `generatedAt`. Pure, so it is unit-tested here rather than in
 * index.mjs, which the Node runner cannot import.
 */
export function describeQfaoResult({ features, generatedAt, fetchedAt }) {
  const date = generatedAt ? new Date(generatedAt) : null;
  const snapshot = date
    ? `snapshot ${date.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}`
    : 'snapshot, date unknown';
  const noun = features.length === 1 ? 'sub-basin' : 'sub-basins';
  return (
    `${features.length} ${noun} · QFAO ${snapshot} · ` +
    `© State of Queensland 2025, CC BY 4.0 · checked ${formatQfaoTime(fetchedAt)}`
  );
}

/**
 * One QFAO feature as draw-port shape items: one item per ring,
 * the same pattern the OpenAIP layer uses — a MultiPolygon's parts
 * and a polygon's hole rings are each their own item, so no part
 * is ever dropped. (A hole ring draws filled like any other ring:
 * the draw port has no hole concept in a single-ring item, and
 * the OpenAIP layer treats rings the same way. The click test
 * below does honour holes, so a click inside a hole never opens
 * the panel for the surrounding basin.)
 * @param {QfaoFeature} feature
 * @param {number} index Snapshot index.
 * @returns {Array<object>} Draw-port shape items.
 */
export function qfaoFeatureToShapeItems(feature, index) {
  const meta = {
    name: feature.sub_name ?? `QFAO sub-basin ${index + 1}`,
    subNumber: feature.sub_number,
    version: feature.version,
    currency: feature.currency,
  };
  const items = [];
  feature.polygons.forEach((polygon, polygonIndex) => {
    polygon.forEach((ring, ringIndex) => {
      items.push({
        id: `qfao:${index}:p${polygonIndex}r${ringIndex}`,
        geometry: {
          kind: 'polygon',
          rings: [ring.map(([lon, lat]) => ({ lon, lat }))],
        },
        fill: hexToRgba(QFAO_COLOR, QFAO_FILL_ALPHA),
        outline: hexToRgba(QFAO_COLOR, QFAO_OUTLINE_ALPHA),
        outlineWidth: 1,
        height: 'clampGround',
        clampTo: 'overlay',
        meta: { ...meta, polygon: polygonIndex, ring: ringIndex },
      });
    });
  });
  return items;
}

/** Shoelace area of one ring, in square degrees. */
export function qfaoRingAreaDeg2(ring) {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}

/** Ray-casting point-in-ring test. */
export function qfaoPointInRing(lon, lat, ring) {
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

/** Bounding box of a feature's rings, for the point-in-polygon prefilter. */
export function qfaoFeatureBBox(feature) {
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const polygon of feature.polygons ?? []) {
    for (const ring of polygon) {
      for (const [lon, lat] of ring) {
        if (lon < west) west = lon;
        if (lon > east) east = lon;
        if (lat < south) south = lat;
        if (lat > north) north = lat;
      }
    }
  }
  return { west, south, east, north };
}

/**
 * Is a lon/lat inside this feature? Inside the outer ring of one
 * of its polygons, and not inside any hole ring of that polygon.
 * A point in a hole is not in the floodplain — the hole is land
 * the delineation left out, and the click must not claim it.
 */
export function qfaoPointInFeature(lon, lat, feature) {
  const box = qfaoFeatureBBox(feature);
  if (lon < box.west || lon > box.east || lat < box.south || lat > box.north)
    return false;
  for (const polygon of feature.polygons ?? []) {
    if (polygon.length === 0) continue;
    if (!qfaoPointInRing(lon, lat, polygon[0])) continue;
    let inHole = false;
    for (let i = 1; i < polygon.length; i++) {
      if (qfaoPointInRing(lon, lat, polygon[i])) {
        inHole = true;
        break;
      }
    }
    if (!inHole) return true;
  }
  return false;
}

/** A feature's area: its smallest outer ring's area (outer ring when one). */
export function qfaoFeatureAreaDeg2(feature) {
  const outers = (feature.polygons ?? [])
    .map((polygon) => polygon[0])
    .filter(Boolean);
  if (outers.length === 0) return Infinity;
  return Math.min(...outers.map(qfaoRingAreaDeg2));
}

/**
 * The floodplain sub-basin covering a lon/lat, if any — the one a
 * click on the globe at that point is a click on. Where sub-basins
 * overlap, the smallest wins, so the most specific basin answers
 * the click.
 * @param {number} lon
 * @param {number} lat
 * @param {Array<QfaoFeature>} features Parsed features.
 * @returns {{feature: QfaoFeature, index: number}|null}
 */
export function qfaoAtPoint(lon, lat, features) {
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || !Array.isArray(features))
    return null;
  let best = null;
  let bestArea = null;
  for (let i = 0; i < features.length; i++) {
    const feature = features[i];
    if (!qfaoPointInFeature(lon, lat, feature)) continue;
    const area = qfaoFeatureAreaDeg2(feature);
    if (bestArea === null || area < bestArea) {
      best = { feature, index: i };
      bestArea = area;
    }
  }
  return best;
}

/** Short form of the broad-estimate warning, for the click panel. */
export const QFAO_SHORT_WARNING =
  'A broad estimate of areas that could be affected by riverine flooding. ' +
  'It does not show flood depth, how often flooding happens, or how likely it is.';

/**
 * Everything the side panel shows for one sub-basin: name,
 * sub-basin number, mapping version and currency date, the
 * short-form broad-estimate warning, and the FloodCheck link.
 * `qra_supply` and `sub_name2` are carried in the snapshot but
 * are not displayed: qra_supply is "Phase 1"/"Phase 2"/"Phase 3"
 * (the QRA supply phase — an internal label whose exact meaning
 * is not sourced), and sub_name2 is a short internal code, usually
 * the sub-basin name with spaces removed and "SB" appended (92 of
 * 118 with the trailing "River" dropped, 17 with the watercourse
 * word kept, 9 exceptions including island names with no "SB" at
 * all). Neither would tell a reader anything; both are recorded
 * in the build record instead.
 * @param {QfaoFeature} feature A parsed feature.
 * @param {object} [options]
 * @param {string|null} [options.generatedAt] The snapshot's `generatedAt`, for the source line.
 * @returns {object} The panel detail.
 */
export function qfaoClickDetail(feature, { generatedAt = null } = {}) {
  const snapshotDate =
    generatedAt && !Number.isNaN(Date.parse(generatedAt))
      ? new Date(generatedAt).toLocaleDateString('en-AU', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : 'date unknown';
  return {
    name: feature.sub_name ?? 'Unnamed sub-basin',
    typeName: 'Floodplain',
    subNumber:
      feature.sub_number !== null && feature.sub_number !== undefined
        ? `No. ${feature.sub_number}`
        : 'unknown',
    versionLine:
      `Version ${feature.version ?? 'unknown'} · ` +
      `currency ${formatQfaoCurrency(feature.currency)}`,
    meaning: QFAO_SHORT_WARNING,
    sourceLine:
      `Queensland Floodplain Assessment Overlay (QFAO) · ` +
      `snapshot ${snapshotDate} · © State of Queensland 2025, CC BY 4.0`,
    liability:
      'Do not decide whether a property floods, is safe, or needs insurance from this layer. ' +
      'For any decision about a property, check the relevant council\'s flood map and planning scheme, and get professional advice.',
    link: { href: QFAO_FLOODCHECK_URL, text: 'Check FloodCheck Queensland' },
  };
}

/**
 * Read the bundled snapshot and parse it. Throws QfaoFeedError
 * with kind `http` for a bad status, `network` when the request
 * itself fails, and `invalid` when the body is not the expected
 * snapshot. The timeout is 60 s, not the 15 s the other layers
 * use: this snapshot is about 100 MB (2.4 million ring points),
 * and a slow disk should not fail a read the server answered.
 * @param {object} [options]
 * @param {Function} [options.fetchImpl] Defaults to global fetch.
 * @param {string} [options.url] Defaults to the bundled snapshot.
 * @param {number} [options.timeoutMs] Defaults to 60 s.
 * @returns {Promise<{features: QfaoFeature[], skipped: number, generatedAt: string|null, fetchedAt: Date}>}
 */
export async function fetchQfaoData({
  fetchImpl = globalThis.fetch,
  url = QFAO_SNAPSHOT_URL,
  timeoutMs = 60_000,
} = {}) {
  if (typeof fetchImpl !== 'function')
    throw new QfaoFeedError('network', 'No fetch available in this page');
  let response;
  try {
    response = await fetchImpl(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { Accept: 'application/json' },
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError')
      throw new QfaoFeedError(
        'network',
        `QFAO snapshot timed out after ${Math.round(timeoutMs / 1000)}s`,
      );
    throw new QfaoFeedError(
      'network',
      `Could not read the QFAO snapshot (${error?.message || 'network error'})`,
    );
  }
  if (!response.ok)
    throw new QfaoFeedError(
      'http',
      `QFAO snapshot answered HTTP ${response.status}`,
    );
  let doc;
  try {
    doc = await response.json();
  } catch {
    throw new QfaoFeedError('invalid', 'QFAO snapshot did not return JSON');
  }
  const parsed = parseQfaoSnapshot(doc);
  if (!Array.isArray(doc?.features))
    throw new QfaoFeedError(
      'invalid',
      'QFAO snapshot is not the expected feature list',
    );
  return { ...parsed, fetchedAt: new Date() };
}
