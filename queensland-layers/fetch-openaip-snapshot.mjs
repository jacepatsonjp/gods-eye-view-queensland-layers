#!/usr/bin/env node
/**
 * Fetch an Australia-wide snapshot of OpenAIP airspace + airfields and
 * write it to openaip-snapshot.json beside this script.
 *
 * Source: OpenAIP's own scheduled data exports — the complete dataset
 * as downloadable files, served anonymously from the public S3 bucket
 * `openaip-system-exports`, no account, no key (see
 * https://www.openaip.net/docs, "Scheduled Data Exports"). The files
 * are re-created daily by OpenAIP.
 *   airspaces: https://storage.openaip.net/openaip-system-exports/au_asp.geojson
 *   airfields: https://storage.openaip.net/openaip-system-exports/au_apt.geojson
 *
 * Why a snapshot, not a live fetch: the layer ships a dated snapshot,
 * like the DJI layer — a fixed picture of one day, with its date on
 * the layer, never presented as live. The exports are GeoJSON; this
 * script keeps only the fields the layer reads (name, ICAO class,
 * type, lower/upper limits, polygon rings for airspaces; name, ICAO
 * code, type, position, elevation for airfields) and drops the
 * contributor ids, timestamps, frequencies, runways and hours of
 * operation. Geometry is kept verbatim — rings are not simplified,
 * smoothed or redrawn, and no height is invented: the lower/upper
 * limits are OpenAIP's own values, as returned.
 *
 * Licence: OpenAIP data is licensed CC BY-NC 4.0
 * (https://creativecommons.org/licenses/by-nc/4.0/) — attribution
 * required, non-commercial. OpenAIP is community data, not
 * authoritative CASA/Airservices data, and the layer says so.
 *
 * Run: `node fetch-openaip-snapshot.mjs` from this folder. No
 * arguments, no keys, no account, stdlib only (global fetch, Node 18+).
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const OPENAIP_EXPORT_BASE =
  'https://storage.openaip.net/openaip-system-exports/';
export const OPENAIP_AIRSPACE_URL = `${OPENAIP_EXPORT_BASE}au_asp.geojson`;
export const OPENAIP_AIRFIELD_URL = `${OPENAIP_EXPORT_BASE}au_apt.geojson`;

const asFiniteNumber = (value) => {
  // Number(null) is 0, so null must be rejected explicitly — a
  // missing elevation is unknown, not 0 m.
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/**
 * Keep one GeoJSON airspace feature, or null when it has no usable
 * polygon. Rings are kept verbatim; a ring with fewer than four
 * points (three corners plus the closing repeat) is dropped, not
 * fixed up. Limits are kept as OpenAIP returns them: value, unit
 * code and reference datum code, unconverted — the layer formats
 * them for display and converts only for its colour bands.
 */
export function compactAirspace(feature) {
  if (!feature || typeof feature !== 'object') return null;
  const props = feature.properties ?? {};
  const geometry = feature.geometry ?? {};
  if (geometry.type !== 'Polygon' || !Array.isArray(geometry.coordinates))
    return null;
  const rings = [];
  for (const ring of geometry.coordinates) {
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
  if (rings.length === 0) return null;
  const limit = (raw) => {
    if (!raw || typeof raw !== 'object') return null;
    const value = asFiniteNumber(raw.value);
    if (value === null) return null;
    return {
      value,
      unit: asFiniteNumber(raw.unit) ?? -1,
      datum: asFiniteNumber(raw.referenceDatum) ?? -1,
    };
  };
  return {
    name:
      typeof props.name === 'string' && props.name.trim()
        ? props.name.trim()
        : 'Unnamed airspace',
    icaoClass: asFiniteNumber(props.icaoClass) ?? -1,
    type: asFiniteNumber(props.type) ?? -1,
    lower: limit(props.lowerLimit),
    upper: limit(props.upperLimit),
    rings,
  };
}

/** Keep one GeoJSON airfield feature, or null with no usable point. */
export function compactAirfield(feature) {
  if (!feature || typeof feature !== 'object') return null;
  const props = feature.properties ?? {};
  const geometry = feature.geometry ?? {};
  if (geometry.type !== 'Point' || !Array.isArray(geometry.coordinates))
    return null;
  const lon = asFiniteNumber(geometry.coordinates[0]);
  const lat = asFiniteNumber(geometry.coordinates[1]);
  if (lon === null || lat === null) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  const elevation =
    props.elevation && typeof props.elevation === 'object'
      ? {
          value: asFiniteNumber(props.elevation.value) ?? null,
          unit: asFiniteNumber(props.elevation.unit) ?? -1,
        }
      : { value: null, unit: -1 };
  return {
    name:
      typeof props.name === 'string' && props.name.trim()
        ? props.name.trim()
        : 'Unnamed airfield',
    icao:
      typeof props.icaoCode === 'string' && props.icaoCode.trim()
        ? props.icaoCode.trim()
        : null,
    type: asFiniteNumber(props.type) ?? -1,
    lon,
    lat,
    elevation,
  };
}

async function fetchGeojson(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(120_000),
    headers: { Accept: 'application/geo+json, application/json' },
  });
  if (!response.ok) throw new Error(`${url} answered HTTP ${response.status}`);
  const doc = await response.json();
  if (!Array.isArray(doc?.features))
    throw new Error(`${url} did not return a GeoJSON FeatureCollection`);
  return {
    doc,
    lastModified: response.headers.get('last-modified'),
  };
}

async function main() {
  const outPath = join(
    dirname(fileURLToPath(import.meta.url)),
    'openaip-snapshot.json',
  );
  const airspaces = await fetchGeojson(OPENAIP_AIRSPACE_URL);
  const airfields = await fetchGeojson(OPENAIP_AIRFIELD_URL);

  const keptAirspaces = [];
  let skippedAirspaces = 0;
  for (const feature of airspaces.doc.features) {
    const kept = compactAirspace(feature);
    if (kept) keptAirspaces.push(kept);
    else skippedAirspaces += 1;
  }
  const keptAirfields = [];
  let skippedAirfields = 0;
  for (const feature of airfields.doc.features) {
    const kept = compactAirfield(feature);
    if (kept) keptAirfields.push(kept);
    else skippedAirfields += 1;
  }

  const snapshot = {
    generatedAt: new Date().toISOString(),
    source: 'OpenAIP scheduled data exports (https://www.openaip.net/docs)',
    sourceAirspaces: OPENAIP_AIRSPACE_URL,
    sourceAirfields: OPENAIP_AIRFIELD_URL,
    sourceLastModified: {
      airspaces: airspaces.lastModified,
      airfields: airfields.lastModified,
    },
    scope: 'Australia-wide',
    licence: 'CC BY-NC 4.0 (https://creativecommons.org/licenses/by-nc/4.0/)',
    licenceNote:
      'OpenAIP data is community data, not authoritative CASA/Airservices data. It must be checked against the official source (AIP, ERSA, NOTAMs) before flying. This snapshot is dated, not live.',
    airspacesCount: keptAirspaces.length,
    airspacesSkipped: skippedAirspaces,
    airfieldsCount: keptAirfields.length,
    airfieldsSkipped: skippedAirfields,
    airspaces: keptAirspaces,
    airfields: keptAirfields,
  };
  writeFileSync(outPath, `${JSON.stringify(snapshot)}\n`, 'utf8');
  console.log(`Wrote ${outPath}`);
  console.log(
    `airspaces ${keptAirspaces.length} kept, ${skippedAirspaces} skipped; ` +
      `airfields ${keptAirfields.length} kept, ${skippedAirfields} skipped`,
  );
  console.log(
    `export last-modified: airspaces ${airspaces.lastModified}, airfields ${airfields.lastModified}`,
  );
}

main().catch((error) => {
  console.error(`fetch-openaip-snapshot failed: ${error.message}`);
  process.exit(1);
});
