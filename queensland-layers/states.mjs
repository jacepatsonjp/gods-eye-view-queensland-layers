/**
 * State borders — the outline of one Australian state or territory,
 * drawn when its folder is opened in the Personal Overlays window
 * (10 Dec 2026, Jace: clicking a state should show its border
 * edges, so the border cutoff is visible).
 *
 * Source: Natural Earth Admin 1 – States, Provinces (10m), public
 * domain, frozen in `states-snapshot.json` by
 * `fetch-states-snapshot.mjs` — the ABS ASGS boundaries were the
 * other candidate, but ABS publishes them behind catalogue pages,
 * not as a single stable GET, so Natural Earth is the one that is
 * actually fetchable and verifiable. Geometry is carried verbatim:
 * no simplification, no precision reduction.
 *
 * Lightweight outline only: one outline-only polygon item per ring,
 * no fill, `pickable: false`, through the app's draw port under
 * `qld-state-borders` — a separate shapes set from every layer, so
 * showing a border cannot disturb a layer (or be disturbed by one).
 * The border is not a layer: it has no toggle, no status line, and
 * it never enters the one-layer-at-a-time rule.
 */

export const STATES_SNAPSHOT_URL = new URL(
  './states-snapshot.json',
  import.meta.url,
);

export const STATE_BORDERS_SHAPES_SET_ID = 'qld-state-borders';

/** The border colour: plain white, so it reads as a boundary, not as a layer. */
export const STATE_BORDER_COLOR = '#FFFFFF';

/** Outline width, pixels. */
export const STATE_BORDER_OUTLINE_WIDTH = 2;

/** The eight states and territories the window lists as folders. */
export const STATE_BORDER_NAMES = Object.freeze([
  'Australian Capital Territory',
  'New South Wales',
  'Northern Territory',
  'Queensland',
  'South Australia',
  'Tasmania',
  'Victoria',
  'Western Australia',
]);

export class StateBordersError extends Error {
  /**
   * @param {'http'|'invalid'|'network'} kind
   * @param {string} message
   */
  constructor(kind, message) {
    super(message);
    this.name = 'StateBordersError';
    this.kind = kind;
  }
}

function hexToRgba(hex, alpha = 1) {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return `rgba(255, 255, 255, ${alpha})`;
  const value = Number.parseInt(match[1], 16);
  const r = (value >> 16) & 0xff;
  const g = (value >> 8) & 0xff;
  const b = value & 0xff;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Validate one snapshot feature into the shape the border code
 * draws: a name, an iso code (may be null), and polygons — a list
 * of polygons, each a list of rings, each ring a list of [lon, lat]
 * number pairs. Returns null for anything that is not that shape,
 * so a bad feature is skipped, never drawn half-made.
 */
export function parseStateBorderFeature(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name =
    typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : null;
  if (!name) return null;
  if (!Array.isArray(raw.polygons)) return null;
  const polygons = [];
  for (const polygon of raw.polygons) {
    if (!Array.isArray(polygon)) return null;
    const rings = [];
    for (const ring of polygon) {
      if (!Array.isArray(ring) || ring.length < 3) return null;
      const points = [];
      for (const point of ring) {
        if (
          !Array.isArray(point) ||
          point.length < 2 ||
          !Number.isFinite(point[0]) ||
          !Number.isFinite(point[1])
        ) {
          return null;
        }
        points.push([point[0], point[1]]);
      }
      rings.push(points);
    }
    polygons.push(rings);
  }
  if (polygons.length === 0) return null;
  return {
    name,
    iso: typeof raw.iso === 'string' ? raw.iso : null,
    polygons,
  };
}

/**
 * Parse a snapshot document into its features, counts and
 * generation date. Features that do not parse are skipped and
 * counted, never thrown — one bad feature must not take the other
 * states' borders down with it.
 */
export function parseStateBordersSnapshot(doc) {
  const rawFeatures = Array.isArray(doc?.features) ? doc.features : [];
  const features = [];
  let skipped = 0;
  for (const raw of rawFeatures) {
    const feature = parseStateBorderFeature(raw);
    if (feature) features.push(feature);
    else skipped += 1;
  }
  let ringCount = 0;
  let ringPoints = 0;
  for (const feature of features) {
    for (const polygon of feature.polygons) {
      ringCount += polygon.length;
      for (const ring of polygon) ringPoints += ring.length;
    }
  }
  const generatedAt =
    typeof doc?.generatedAt === 'string' && doc.generatedAt.trim()
      ? doc.generatedAt.trim()
      : null;
  return { features, skipped, ringCount, ringPoints, generatedAt };
}

/**
 * Read the bundled snapshot. The fetch is injectable for tests; the
 * default reads the file next to this module.
 */
export async function fetchStateBorders({
  fetchImpl = globalThis.fetch,
  url = STATES_SNAPSHOT_URL,
  timeoutMs = 30_000,
} = {}) {
  if (typeof fetchImpl !== 'function')
    throw new StateBordersError('network', 'No fetch available in this page');
  let response;
  try {
    response = await fetchImpl(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { Accept: 'application/json' },
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError')
      throw new StateBordersError(
        'network',
        `State borders snapshot timed out after ${Math.round(timeoutMs / 1000)}s`,
      );
    throw new StateBordersError(
      'network',
      `Could not read the state borders snapshot (${error?.message || 'network error'})`,
    );
  }
  if (!response.ok)
    throw new StateBordersError(
      'http',
      `State borders snapshot answered HTTP ${response.status}`,
    );
  let doc;
  try {
    doc = await response.json();
  } catch {
    throw new StateBordersError(
      'invalid',
      'State borders snapshot did not return JSON',
    );
  }
  if (!Array.isArray(doc?.features))
    throw new StateBordersError(
      'invalid',
      'State borders snapshot is not the expected feature list',
    );
  const parsed = parseStateBordersSnapshot(doc);
  return { ...parsed, fetchedAt: new Date() };
}

/** The snapshot feature with this name, or null. Names match the window's state folders exactly. */
export function stateBorderForName(features, name) {
  if (!Array.isArray(features) || typeof name !== 'string') return null;
  return features.find((feature) => feature.name === name) ?? null;
}

/**
 * One draw-port shape item per ring: an outline-only polygon, no
 * fill, clamped to the ground. A ring is drawn as its own item so
 * a state with islands (Queensland's 28 rings, Tasmania's 12)
 * shows every coastline, not just the mainland outline — and a
 * hole ring draws as its own outline too, which is what a border
 * is. The item carries no pickable flag: the shapes set itself is
 * created pickable:false, the same contract as the DJI and flood
 * polygon sets.
 */
export function stateBorderToShapeItems(feature, index) {
  const items = [];
  feature.polygons.forEach((polygon, polygonIndex) => {
    polygon.forEach((ring, ringIndex) => {
      items.push({
        id: `qld-state-border:${index}:p${polygonIndex}r${ringIndex}`,
        geometry: {
          kind: 'polygon',
          rings: [ring.map(([lon, lat]) => ({ lon, lat }))],
        },
        fill: null,
        outline: hexToRgba(STATE_BORDER_COLOR, 1),
        outlineWidth: STATE_BORDER_OUTLINE_WIDTH,
        outlineOnly: true,
        height: 'clampGround',
        clampTo: 'overlay',
        meta: {
          name: feature.name,
          polygon: polygonIndex,
          ring: ringIndex,
        },
      });
    });
  });
  return items;
}

/** Shape items for every feature in `names`, in window order. */
export function stateBordersToShapeItems(features, names) {
  const items = [];
  for (const name of names) {
    const feature = stateBorderForName(features, name);
    if (!feature) continue;
    items.push(
      ...stateBorderToShapeItems(feature, features.indexOf(feature)),
    );
  }
  return items;
}
