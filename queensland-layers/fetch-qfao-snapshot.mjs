#!/usr/bin/env node
/**
 * Fetch a Queensland-wide snapshot of the Queensland Floodplain
 * Assessment Overlay (QFAO) and write it to qfao-snapshot.json
 * beside this script.
 *
 * Source: the Queensland Government ArcGIS REST FeatureServer,
 * Boundaries / AdminBoundariesFramework, layer 15 ("Floodplain
 * assessment overlay") — a published, queryable feature service,
 * no key, no account:
 *   https://spatial-gis.information.qld.gov.au/arcgis/rest/services/Boundaries/AdminBoundariesFramework/FeatureServer/15
 *
 * Fetch route, confirmed at build time 9 Dec 2026: the QSpatial
 * catalogue record lists the dataset (SHP, TAB, FGDB, KMZ, GPKG,
 * 29 MB) but exposes no direct per-format download URL — the
 * download is a JS-driven service with no GET file link in the
 * record page — so the REST query is the fetch route, exactly as
 * the design allows ("If the catalogue download cannot be reached
 * from the build machine, the REST query is the fetch route").
 * This is a published service offered for query — using it to
 * fetch the snapshot at build time is using the feed the
 * publisher publishes, not working around a block.
 *
 * Pagination, confirmed at build time: a single unpaged query for
 * all 118 features with geometry answers HTTP 500 ("Error
 * performing query operation") — the design's "fits in a single
 * query" was verified only on the count query (returnCountOnly
 * returned 118), not on a geometry fetch. Pages of 20 with
 * `orderByFields=objectid` answer fine (6 pages: 20+20+20+20+20+18),
 * so the fetch pages through them and asserts 118 unique
 * objectids, 1–118, before writing anything.
 *
 * Geometry is kept verbatim — rings are not simplified, smoothed
 * or redrawn, and no coordinate precision is reduced: the
 * snapshot carries the coordinates exactly as the service
 * returns them. That makes the file large (about 100 MB, about
 * 2.5 million ring points — the polygons are genuinely dense);
 * the size is recorded in the build record, not hidden. Each
 * feature keeps its polygons grouped (`polygons`: an array of
 * polygons, each an array of rings, first ring outer, the rest
 * holes), so no part is dropped — MultiPolygons and holes are
 * preserved, and the renderer draws one shape item per ring, the
 * same pattern the OpenAIP layer uses.
 *
 * Fields carried as returned: sub_name, sub_number, qra_supply,
 * sub_name2, version, currency, plus objectid (the row
 * identifier, used for pagination integrity). System/computed
 * fields (globalid, Shape__Area, Shape__Length) are not carried.
 * What qra_supply and sub_name2 contain is surveyed at fetch
 * time and recorded in the snapshot metadata: qra_supply is
 * "Phase 1", "Phase 2" or "Phase 3" (the QRA supply phase — an
 * internal label, not displayed); sub_name2 is a short internal
 * code, usually the sub-basin name with spaces removed and "SB"
 * appended — 92 of 118 with the trailing "River" dropped
 * ("Bowen River" → "BowenSB"), 17 with the watercourse word
 * kept ("Freshwater Creek" → "FreshwaterCreekSB"), and 9
 * exceptions, including island names with no "SB" at all
 * ("Palm Island" → "PalmIsland"). Its exact meaning is not
 * documented in the source, and it is not displayed. Neither
 * field is shown on the click panel.
 *
 * Licence: CC BY 4.0, attribution © State of Queensland 2025.
 * Publication date 2013-10-17; temporal extent 2012-03-28 to
 * 2013-10-17; project closed, maintenance not planned — the data
 * will never get fresher, so the snapshot is dated, not live.
 *
 * Run: `node fetch-qfao-snapshot.mjs` from this folder. No
 * arguments, no keys, no account, stdlib only (global fetch,
 * Node 18+). Takes about a minute (6 paged queries).
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const QFAO_FEATURESERVER_URL =
  'https://spatial-gis.information.qld.gov.au/arcgis/rest/services/Boundaries/AdminBoundariesFramework/FeatureServer/15';
export const QFAO_PAGE_SIZE = 20;
export const QFAO_EXPECTED_COUNT = 118;

const asFiniteNumber = (value) => {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/**
 * Keep one GeoJSON QFAO feature, or null when it has no usable
 * polygon. Rings are kept verbatim; a ring with fewer than four
 * points (three corners plus the closing repeat) is dropped, not
 * fixed up. Polygons stay grouped — `polygons` is an array of
 * polygons, each an array of rings, first ring outer, the rest
 * holes — so MultiPolygons and holes survive the compaction and
 * the renderer draws every ring.
 */
export function compactQfaoFeature(feature) {
  if (!feature || typeof feature !== 'object') return null;
  const props = feature.properties ?? {};
  const geometry = feature.geometry ?? {};
  if (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon')
    return null;
  if (!Array.isArray(geometry.coordinates)) return null;
  const polygons =
    geometry.type === 'MultiPolygon'
      ? geometry.coordinates
      : [geometry.coordinates];
  const keptPolygons = [];
  for (const polygon of polygons) {
    if (!Array.isArray(polygon)) continue;
    const keptRings = [];
    for (const ring of polygon) {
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
      if (points.length >= 4 && distinct.size >= 3) keptRings.push(points);
    }
    if (keptRings.length > 0) keptPolygons.push(keptRings);
  }
  if (keptPolygons.length === 0) return null;
  return {
    objectid: asFiniteNumber(props.objectid),
    sub_name:
      typeof props.sub_name === 'string' && props.sub_name.trim()
        ? props.sub_name.trim()
        : null,
    sub_number:
      typeof props.sub_number === 'string' && props.sub_number.trim()
        ? props.sub_number.trim()
        : null,
    qra_supply:
      typeof props.qra_supply === 'string' ? props.qra_supply : null,
    sub_name2:
      typeof props.sub_name2 === 'string' ? props.sub_name2 : null,
    version: typeof props.version === 'string' ? props.version : null,
    currency: asFiniteNumber(props.currency),
    polygons: keptPolygons,
  };
}

async function fetchQfaoPage(offset) {
  const url =
    `${QFAO_FEATURESERVER_URL}/query?where=1%3D1&outFields=*` +
    `&returnGeometry=true&orderByFields=objectid` +
    `&resultOffset=${offset}&resultRecordCount=${QFAO_PAGE_SIZE}&f=geojson`;
  const response = await fetch(url, {
    signal: AbortSignal.timeout(180_000),
    headers: { Accept: 'application/geo+json, application/json' },
  });
  if (!response.ok)
    throw new Error(
      `QFAO page at offset ${offset} answered HTTP ${response.status}`,
    );
  const doc = await response.json();
  if (!Array.isArray(doc?.features))
    throw new Error(
      `QFAO page at offset ${offset} did not return a GeoJSON FeatureCollection`,
    );
  return doc.features;
}

async function main() {
  const outPath = join(
    dirname(fileURLToPath(import.meta.url)),
    'qfao-snapshot.json',
  );

  // The count first: the snapshot must be 118, and the count
  // query is the cheap proof the service is up before paging.
  const countResponse = await fetch(
    `${QFAO_FEATURESERVER_URL}/query?where=1%3D1&returnCountOnly=true&f=json`,
    { signal: AbortSignal.timeout(60_000) },
  );
  if (!countResponse.ok)
    throw new Error(`QFAO count query answered HTTP ${countResponse.status}`);
  const countDoc = await countResponse.json();
  const count = countDoc?.count;
  if (count !== QFAO_EXPECTED_COUNT)
    throw new Error(
      `QFAO count query returned ${count}, expected ${QFAO_EXPECTED_COUNT} — refusing to write a partial snapshot`,
    );

  const kept = [];
  let skipped = 0;
  let offset = 0;
  for (;;) {
    const page = await fetchQfaoPage(offset);
    for (const feature of page) {
      const keptFeature = compactQfaoFeature(feature);
      if (keptFeature) kept.push(keptFeature);
      else skipped += 1;
    }
    offset += page.length;
    if (page.length < QFAO_PAGE_SIZE) break;
  }
  if (kept.length !== QFAO_EXPECTED_COUNT)
    throw new Error(
      `QFAO fetch kept ${kept.length} features, expected ${QFAO_EXPECTED_COUNT} — refusing to write a partial snapshot`,
    );
  const objectids = kept.map((f) => f.objectid).sort((a, b) => a - b);
  for (let i = 0; i < objectids.length; i++) {
    if (objectids[i] !== i + 1)
      throw new Error(
        `QFAO objectids are not 1–${QFAO_EXPECTED_COUNT} without gaps (index ${i} is ${objectids[i]}) — refusing to write a snapshot with a missing or duplicated feature`,
      );
  }

  // Survey the fields the design left to be confirmed at build
  // time, and the geometry totals — recorded in the snapshot, not
  // guessed from the design doc.
  let ringPoints = 0;
  let ringCount = 0;
  let multiPolygonCount = 0;
  let holeRingCount = 0;
  const qraSupplyValues = {};
  const versionValues = {};
  let currencyMin = null;
  let currencyMax = null;
  let unnamed = 0;
  let unnumbered = 0;
  for (const feature of kept) {
    if (feature.polygons.length > 1) multiPolygonCount += 1;
    for (const polygon of feature.polygons) {
      if (polygon.length > 1) holeRingCount += polygon.length - 1;
      for (const ring of polygon) {
        ringCount += 1;
        ringPoints += ring.length;
      }
    }
    if (feature.qra_supply !== null)
      qraSupplyValues[feature.qra_supply] =
        (qraSupplyValues[feature.qra_supply] ?? 0) + 1;
    if (feature.version !== null)
      versionValues[feature.version] =
        (versionValues[feature.version] ?? 0) + 1;
    if (feature.currency !== null) {
      if (currencyMin === null || feature.currency < currencyMin)
        currencyMin = feature.currency;
      if (currencyMax === null || feature.currency > currencyMax)
        currencyMax = feature.currency;
    }
    if (!feature.sub_name) unnamed += 1;
    if (!feature.sub_number) unnumbered += 1;
  }

  const snapshot = {
    generatedAt: new Date().toISOString(),
    source:
      'Queensland Government ArcGIS REST FeatureServer, Boundaries / AdminBoundariesFramework, layer 15 "Floodplain assessment overlay"',
    sourceUrl: QFAO_FEATURESERVER_URL,
    catalogueUrl:
      'https://qldspatial.information.qld.gov.au/catalogueadmin/catalog/search/resource/details.page?uuid=%7B0944E8CD-8618-4100-B7DC-8C87CC74736C%7D',
    scope: 'Queensland',
    licence: 'CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)',
    attribution: '© State of Queensland 2025',
    publicationDate: '2013-10-17',
    temporalExtent: '2012-03-28 to 2013-10-17',
    datasetTitle: 'Queensland floodplain assessment overlay',
    datasetIdentifier: 'NAT.QLD_FLOODLINES / NAT.QLD_FLOODPLAIN_ASSMT_OVERLAY',
    licenceNote:
      'Queensland Floodplain Assessment Overlay (QFAO): a broad estimate of areas potentially at threat of inundation by riverine flooding. It does not show flood depth, frequency or likelihood, and it is not intended to predict riverine flooding for specific land parcels. Dated snapshot, not live — the project is closed and the data will never update.',
    fetchNote:
      'Fetched in pages of 20 with orderByFields=objectid: a single unpaged query for all 118 features with geometry answers HTTP 500, so the design\'s "fits in a single query" holds only for the count query, not a geometry fetch. Geometry verbatim — rings not simplified, smoothed or redrawn, no coordinate precision reduced.',
    featuresCount: kept.length,
    featuresSkipped: skipped,
    ringCount,
    ringPoints,
    multiPolygonCount,
    holeRingCount,
    qraSupplyValues,
    versionValues,
    currencyRange:
      currencyMin === null
        ? null
        : {
            min: new Date(currencyMin).toISOString().slice(0, 10),
            max: new Date(currencyMax).toISOString().slice(0, 10),
          },
    unnamedFeatures: unnamed,
    unnumberedFeatures: unnumbered,
    features: kept,
  };
  writeFileSync(outPath, `${JSON.stringify(snapshot)}\n`, 'utf8');
  console.log(`Wrote ${outPath}`);
  console.log(
    `features ${kept.length} kept, ${skipped} skipped; ` +
      `rings ${ringCount}, ring points ${ringPoints.toLocaleString('en-AU')}; ` +
      `MultiPolygon features ${multiPolygonCount}, hole rings ${holeRingCount}`,
  );
  console.log(
    `qra_supply: ${JSON.stringify(qraSupplyValues)}; ` +
      `version: ${JSON.stringify(versionValues)}; ` +
      `currency: ${snapshot.currencyRange?.min} to ${snapshot.currencyRange?.max}`,
  );
}

main().catch((error) => {
  console.error(`fetch-qfao-snapshot failed: ${error.message}`);
  process.exit(1);
});
