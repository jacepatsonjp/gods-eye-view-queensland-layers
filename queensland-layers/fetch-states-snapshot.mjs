/**
 * Fetch the Natural Earth Admin 1 – States, Provinces (10m) GeoJSON and
 * extract the Australian features into `states-snapshot.json`, the
 * frozen snapshot the state-border outlines draw from.
 *
 * Why Natural Earth (10 Dec 2026, Jace): the state borders need a
 * free public dataset — no API key, no account. Natural Earth is
 * public domain, and its admin-1 file is fetchable as one GeoJSON
 * from GitHub raw. The ABS ASGS state boundaries were the other
 * candidate, but ABS publishes them as a shapefile/GeoJSON download
 * behind its catalogue pages, not as a single stable GET — so
 * Natural Earth is the one that is actually fetchable and
 * verifiable. Geometry is carried verbatim: no simplification, no
 * coordinate precision reduction — the 10m file is already the
 * detailed one, and the Australia extract is ~400 KB.
 *
 * Run: `node fetch-states-snapshot.mjs` from this folder. It writes
 * `states-snapshot.json` next to this script.
 */
import { writeFileSync } from 'node:fs';

const SOURCE_URL =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson';

const response = await fetch(SOURCE_URL, {
  signal: AbortSignal.timeout(120_000),
  headers: { Accept: 'application/geo+json,application/json' },
});
if (!response.ok) {
  throw new Error(
    `Natural Earth admin-1 fetch answered HTTP ${response.status}`,
  );
}
const doc = await response.json();
if (!Array.isArray(doc?.features)) {
  throw new Error('Natural Earth admin-1 did not return a feature list');
}

const generatedAt = new Date().toISOString();
let ringCount = 0;
let ringPoints = 0;
const features = [];
for (const raw of doc.features) {
  if (raw?.properties?.admin !== 'Australia') continue;
  const geometry = raw?.geometry;
  if (!geometry || (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon')) continue;
  const name =
    typeof raw.properties?.name === 'string' && raw.properties.name.trim()
      ? raw.properties.name.trim()
      : null;
  if (!name) continue;
  const polygons =
    geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  // Validate the shape before carrying it: every ring is a list of
  // [lon, lat] number pairs, closed or not — carried verbatim.
  let valid = true;
  for (const polygon of polygons) {
    if (!Array.isArray(polygon)) { valid = false; break; }
    for (const ring of polygon) {
      if (!Array.isArray(ring)) { valid = false; break; }
      for (const point of ring) {
        if (
          !Array.isArray(point) ||
          point.length < 2 ||
          !Number.isFinite(point[0]) ||
          !Number.isFinite(point[1])
        ) { valid = false; break; }
      }
      if (!valid) break;
    }
    if (!valid) break;
  }
  if (!valid) continue;
  for (const polygon of polygons) {
    ringCount += polygon.length;
    for (const ring of polygon) ringPoints += ring.length;
  }
  features.push({
    name,
    iso:
      typeof raw.properties?.iso_3166_2 === 'string'
        ? raw.properties.iso_3166_2
        : null,
    polygons,
  });
}

features.sort((a, b) => a.name.localeCompare(b.name));

const snapshot = {
  generatedAt,
  source: 'Natural Earth, Admin 1 – States, Provinces (10m)',
  sourceUrl: SOURCE_URL,
  licence: 'Public domain (Natural Earth data is in the public domain)',
  attribution: 'Made with Natural Earth. Free vector and raster map data @ naturalearthdata.com.',
  featuresCount: features.length,
  ringCount,
  ringPoints,
  features,
};

writeFileSync(
  new URL('./states-snapshot.json', import.meta.url),
  `${JSON.stringify(snapshot)}\n`,
);

console.log(
  `states-snapshot.json: ${features.length} features, ${ringCount} rings, ${ringPoints.toLocaleString('en-AU')} ring points, generated ${generatedAt}`,
);
for (const feature of features) {
  const rings = feature.polygons.reduce((sum, polygon) => sum + polygon.length, 0);
  console.log(`  ${feature.name} (${feature.iso ?? 'no iso'}): ${rings} rings`);
}
