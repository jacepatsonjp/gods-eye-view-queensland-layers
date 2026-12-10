#!/usr/bin/env node
/**
 * Fetch an Australia-wide snapshot of DJI FlySafe GEO zones and write
 * it to dji-snapshot.json beside this script.
 *
 * Why a snapshot, not a live fetch: DJI's FlySafe API is undocumented
 * and its CORS header only allows https://store.dji.com, so a browser
 * on the globe cannot read it directly. The API does answer server-side
 * with no key, so this script pulls it once and the layer ships the
 * dated snapshot, shipped beside the layer code.
 *
 * Source: https://www-api.dji.com/api/geo/areas (DJI FlySafe GEO zones,
 * the same data behind https://www.dji.com/flysafe/geo-map). Drone
 * model `spark` is the library default and returns the full zone set;
 * levels are DJI's own (0 Warning, 1 Authorization, 2 Restricted,
 * 3 Enhanced Warning, 4 Regulatory Restricted, 5/7 Recommended,
 * 6 Altitude, 8 Approved for Light UAVs (China), 9 Densely Populated).
 * DJI states no licence for this data. It is a safety layer, not the
 * binding airspace: CASA publishes the rules that bind a pilot.
 *
 * Scope: Australia-wide (decided 8 Dec 2026 — if we are doing
 * DJI for Queensland, do it for the whole country; it is static
 * information). The layer lives in the Queensland pack because that
 * is where it was built, but its zones cover all of Australia.
 *
 * Run: `node fetch-dji-snapshot.mjs` from this folder. No arguments,
 * no keys, stdlib only (global fetch, Node 18+).
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const API_URL = 'https://www-api.dji.com/api/geo/areas';
const DRONE = 'spark';
const SEARCH_RADIUS_M = 150_000;

/**
 * Australia, as a bounding box, for clipping only — not a legal
 * boundary. Longitude 112.5–154 and latitude -44 to -10 keeps the
 * mainland, Tasmania and the Torres Strait islands in, and New
 * Zealand (lon 166+), Papua New Guinea (lat -10 and north) and
 * Indonesia out. Zones outside the box are dropped and counted.
 */
export const AU_CLIP_BOX = Object.freeze({
  minLon: 112.5,
  maxLon: 154.0,
  minLat: -44.0,
  maxLat: -10.0,
});

/** Is this point inside the Australia clip box? */
export function pointInAustralia(lon, lat, box = AU_CLIP_BOX) {
  return (
    lon >= box.minLon &&
    lon <= box.maxLon &&
    lat >= box.minLat &&
    lat <= box.maxLat
  );
}

/** Query centres spread across Australia, [name, lng, lat]. */
export const AU_QUERY_CENTRES = [
  ['Brisbane', 153.025, -27.47],
  ['Gold Coast', 153.43, -28.0],
  ['Sunshine Coast', 153.05, -26.65],
  ['Toowoomba', 151.95, -27.56],
  ['Ipswich', 152.76, -27.62],
  ['Cairns', 145.77, -16.92],
  ['Townsville', 146.82, -19.26],
  ['Mackay', 149.18, -21.14],
  ['Rockhampton', 150.51, -23.38],
  ['Bundaberg', 152.35, -24.87],
  ['Gladstone', 151.26, -23.84],
  ['Mount Isa', 139.49, -20.73],
  ['Longreach', 144.25, -23.44],
  ['Charleville', 146.24, -26.4],
  ['Roma', 148.79, -26.57],
  ['Emerald', 148.16, -23.53],
  ['Weipa', 141.87, -12.63],
  ['Cooktown', 145.25, -15.47],
  ['Horn Island', 142.29, -10.59],
  ['Cloncurry', 140.51, -20.7],
  ['Normanton', 141.07, -17.67],
  ['Hughenden', 144.2, -20.85],
  ['Charters Towers', 146.26, -20.09],
  ['Ingham', 146.16, -18.65],
  ['Innisfail', 146.03, -17.53],
  ['Atherton', 145.48, -17.27],
  ['Mareeba', 145.42, -17.0],
  ['Port Douglas', 145.77, -16.48],
  ['Bowen', 148.24, -20.01],
  ['Ayr', 147.4, -19.58],
  ['Proserpine', 148.55, -20.49],
  ['Gympie', 152.67, -26.19],
  ['Maryborough', 152.71, -25.54],
  ['Hervey Bay', 152.88, -25.32],
  ['Kingaroy', 151.84, -26.58],
  ['Warwick', 152.03, -28.22],
  ['Goondiwindi', 150.31, -28.55],
  ['St George', 148.58, -28.03],
  ['Cunnamulla', 145.62, -28.03],
  ['Thargomindah', 143.81, -27.99],
  ['Quilpie', 144.25, -26.61],
  ['Windorah', 142.67, -25.41],
  ['Birdsville', 139.35, -25.9],
  ['Boulia', 139.9, -22.91],
  ['Bedourie', 139.46, -24.35],
  ['Camooweal', 138.12, -19.92],
  ['Doomadgee', 141.58, -17.94],
  ['Burketown', 139.55, -17.74],
  ['Karumba', 140.84, -17.49],
  ['Mornington Island', 139.2, -16.6],
  ['Mapoon', 141.88, -12.02],
  ['Aurukun', 141.85, -13.35],
  ['Kowanyama', 141.75, -15.49],
  ['Lockhart River', 143.3, -12.79],
  ['Coen', 143.11, -13.76],
  ['Blackall', 145.43, -24.43],
  ['Barcaldine', 145.3, -23.57],
  ['Tambo', 146.25, -24.88],
  ['Blackwater', 148.81, -23.6],
  ['Dysart', 148.36, -22.62],
  ['Moranbah', 148.08, -22.06],
  ['Clermont', 147.62, -22.77],
  ['Winton', 143.09, -22.36],
  ['Richmond', 143.14, -20.73],
  ['Croydon', 141.61, -18.2],
  ['Georgetown', 143.55, -18.29],
  ['Gulf country', 140.0, -17.0],
  ['Far west', 142.0, -25.0],
  ['South-west', 144.0, -27.0],
  // New South Wales
  ['Sydney', 151.21, -33.87],
  ['Newcastle', 151.78, -32.93],
  ['Wollongong', 150.89, -34.43],
  ['Coffs Harbour', 153.12, -30.3],
  ['Port Macquarie', 152.91, -31.43],
  ['Tamworth', 150.93, -31.09],
  ['Dubbo', 148.6, -32.26],
  ['Wagga Wagga', 147.36, -35.12],
  ['Albury', 146.92, -36.08],
  ['Orange', 149.1, -33.28],
  ['Bathurst', 149.58, -33.42],
  ['Ballina', 153.56, -28.87],
  ['Lismore', 153.28, -28.81],
  ['Armidale', 151.67, -30.51],
  ['Broken Hill', 141.46, -31.96],
  ['Griffith', 146.05, -34.29],
  ['Grafton', 152.93, -29.69],
  ['Taree', 152.45, -31.91],
  ['Nowra', 150.6, -34.88],
  ['Goulburn', 149.72, -34.75],
  ['Bega', 149.84, -36.68],
  ['Deniliquin', 144.97, -35.53],
  ['Moree', 149.85, -29.46],
  ['Narrabri', 149.78, -30.33],
  ['Mudgee', 149.59, -32.59],
  ['Parkes', 148.0, -33.14],
  ['Forbes', 148.0, -33.38],
  ['Cowra', 148.68, -33.83],
  ['Young', 148.3, -34.31],
  ['Cootamundra', 148.03, -34.64],
  ['Tumut', 148.22, -35.3],
  ['Batemans Bay', 150.18, -35.71],
  ['Eden', 149.9, -37.07],
  ['Merimbula', 149.9, -36.89],
  ['Jindabyne', 148.62, -36.42],
  ['Cooma', 149.13, -36.23],
  ['Yass', 148.91, -34.84],
  ['Bourke', 145.94, -30.09],
  ['Cobar', 145.83, -31.49],
  ['Nyngan', 147.19, -31.55],
  ['Walgett', 148.12, -30.02],
  ['Lightning Ridge', 147.92, -29.43],
  ['Tenterfield', 152.02, -29.05],
  ['Glen Innes', 151.74, -29.74],
  ['Inverell', 151.11, -29.77],
  ['Kempsey', 152.84, -31.08],
  ['Maitland', 151.55, -32.73],
  ['Singleton', 151.18, -32.56],
  ['Muswellbrook', 150.89, -32.27],
  ['Scone', 150.87, -32.05],
  // Victoria
  ['Melbourne', 144.96, -37.81],
  ['Geelong', 144.36, -38.15],
  ['Ballarat', 143.85, -37.56],
  ['Bendigo', 144.28, -36.76],
  ['Mildura', 142.16, -34.21],
  ['Wodonga', 146.89, -36.12],
  ['Shepparton', 145.4, -36.38],
  ['Warrnambool', 142.48, -38.38],
  ['Traralgon', 146.54, -38.2],
  ['Sale', 147.07, -38.11],
  ['Horsham', 142.2, -36.71],
  ['Hamilton', 142.03, -37.74],
  ['Portland', 141.61, -38.35],
  ['Swan Hill', 143.55, -35.34],
  ['Echuca', 144.75, -36.14],
  ['Wangaratta', 146.32, -36.36],
  ['Benalla', 145.98, -36.55],
  ['Seymour', 145.13, -37.03],
  ['Lakes Entrance', 148.0, -37.88],
  ['Bairnsdale', 147.63, -37.83],
  ['Orbost', 148.46, -37.71],
  ['Mallacoota', 149.76, -37.56],
  ['Morwell', 146.4, -38.24],
  ['Warragul', 145.93, -38.16],
  ['Frankston', 145.13, -38.14],
  ['Stawell', 142.78, -37.06],
  ['Ararat', 142.93, -37.28],
  ['Colac', 143.58, -38.34],
  ['Camperdown', 143.15, -38.23],
  // Tasmania
  ['Hobart', 147.33, -42.88],
  ['Launceston', 147.14, -41.44],
  ['Devonport', 146.35, -41.18],
  ['Burnie', 145.91, -41.05],
  ['Queenstown', 145.55, -42.08],
  ['Strahan', 145.32, -42.15],
  ['St Helens', 148.3, -41.32],
  ['Smithton', 145.12, -40.84],
  ['Scottsdale', 147.52, -41.16],
  ['New Norfolk', 147.06, -42.78],
  // South Australia
  ['Adelaide', 138.6, -34.93],
  ['Port Lincoln', 135.88, -34.72],
  ['Whyalla', 137.58, -33.04],
  ['Port Augusta', 137.76, -32.49],
  ['Mount Gambier', 140.78, -37.83],
  ['Ceduna', 133.68, -32.13],
  ['Coober Pedy', 134.75, -29.01],
  ['Renmark', 140.75, -34.17],
  ['Berri', 140.6, -34.28],
  ['Murray Bridge', 139.27, -35.12],
  ['Victor Harbor', 138.62, -35.55],
  ['Port Pirie', 138.01, -33.18],
  ['Kadina', 137.71, -33.96],
  ['Roxby Downs', 136.88, -30.56],
  ['Woomera', 136.83, -31.2],
  ['Marla', 133.0, -27.3],
  ['Oodnadatta', 135.45, -27.55],
  ['Marree', 138.06, -29.65],
  ['Innamincka', 140.74, -27.74],
  ['Kimba', 136.42, -33.14],
  ['Streaky Bay', 134.21, -32.8],
  ['Elliston', 134.88, -33.65],
  ['Penneshaw', 137.74, -35.72],
  ['Kingscote', 137.64, -35.65],
  // Western Australia
  ['Perth', 115.86, -31.95],
  ['Broome', 122.24, -17.96],
  ['Port Hedland', 118.58, -20.31],
  ['Karratha', 116.85, -20.74],
  ['Kalgoorlie', 121.47, -30.75],
  ['Albany', 117.88, -35.03],
  ['Esperance', 121.89, -33.86],
  ['Geraldton', 114.7, -28.78],
  ['Exmouth', 114.13, -21.93],
  ['Kununurra', 128.74, -15.77],
  ['Bunbury', 115.64, -33.33],
  ['Busselton', 115.35, -33.65],
  ['Margaret River', 115.08, -33.95],
  ['Mandurah', 115.72, -32.53],
  ['Rockingham', 115.74, -32.27],
  ['Fremantle', 115.75, -32.06],
  ['Joondalup', 115.77, -31.75],
  ['Midland', 116.01, -31.89],
  ['Northam', 116.67, -31.65],
  ['Merredin', 118.28, -31.48],
  ['Southern Cross', 119.33, -31.23],
  ['Coolgardie', 121.16, -30.95],
  ['Norseman', 121.79, -32.2],
  ['Ravensthorpe', 120.05, -33.58],
  ['Hopetoun', 120.13, -33.95],
  ['Denmark', 117.36, -34.96],
  ['Walpole', 115.68, -34.98],
  ['Manjimup', 116.15, -34.24],
  ['Bridgetown', 116.14, -33.96],
  ['Collie', 116.15, -33.36],
  ['Harvey', 115.9, -33.08],
  ['Pinjarra', 115.87, -32.63],
  ['Waroona', 115.93, -32.86],
  ['Dunsborough', 115.1, -33.61],
  ['Augusta', 115.16, -34.31],
  ['Pemberton', 116.04, -34.45],
  ['Katanning', 117.56, -33.69],
  ['Narrogin', 117.18, -32.94],
  ['Wagin', 117.34, -33.31],
  ['Lake Grace', 118.46, -33.1],
  ['Hyden', 118.9, -32.45],
  ['Corrigin', 117.87, -32.33],
  ['Kellerberrin', 117.72, -31.63],
  ['Cunderdin', 117.24, -31.65],
  ['York', 116.77, -31.89],
  ['Toodyay', 116.47, -31.55],
  ['Gingin', 115.91, -31.35],
  ['Lancelin', 115.33, -31.02],
  ['Jurien Bay', 115.04, -30.3],
  ['Dongara', 114.93, -29.25],
  ['Carnarvon', 113.66, -24.87],
  ['Coral Bay', 113.77, -23.15],
  ['Onslow', 115.11, -21.64],
  ['Dampier', 116.71, -20.66],
  ['Roebourne', 117.14, -20.77],
  ['Wickham', 117.14, -20.68],
  ['Tom Price', 117.79, -22.69],
  ['Paraburdoo', 117.67, -23.2],
  ['Newman', 119.73, -23.36],
  ['Nullagine', 120.09, -21.88],
  ['Marble Bar', 119.75, -21.17],
  ['Telfer', 122.23, -21.71],
  ['Fitzroy Crossing', 125.58, -18.2],
  ['Halls Creek', 127.67, -18.23],
  ['Wyndham', 128.12, -15.49],
  ['Derby', 123.64, -17.3],
  ['Balgo', 128.9, -20.14],
  ['Warburton', 126.58, -26.13],
  ['Laverton', 122.4, -28.63],
  ['Leonora', 121.33, -28.89],
  ['Leinster', 120.7, -27.92],
  ['Wiluna', 120.23, -26.6],
  ['Meekatharra', 118.49, -26.59],
  ['Mount Magnet', 117.85, -28.06],
  ['Cue', 117.9, -27.42],
  ['Sandstone', 119.3, -27.99],
  ['Paynes Find', 117.68, -29.27],
  ['Yalgoo', 116.68, -28.34],
  ['Mullewa', 115.51, -28.54],
  ['Morawa', 116.01, -29.2],
  ['Perenjori', 116.28, -29.44],
  ['Dalwallinu', 116.66, -30.28],
  ['Wongan Hills', 116.73, -30.89],
  ['Moora', 116.0, -30.64],
  ['Cervantes', 115.17, -30.5],
  // Northern Territory
  ['Darwin', 130.84, -12.46],
  ['Alice Springs', 133.88, -23.81],
  ['Katherine', 132.27, -14.47],
  ['Tennant Creek', 134.19, -19.65],
  ['Nhulunbuy', 136.78, -12.18],
  ['Yulara', 131.04, -25.24],
  ['Jabiru', 132.89, -12.67],
  ['Borroloola', 136.3, -16.07],
  ['Elliott', 133.54, -17.55],
  ['Ti Tree', 133.42, -22.13],
  ['Kulgera', 133.3, -25.84],
  // Australian Capital Territory
  ['Canberra', 149.13, -35.28],
  // Remote fillers
  ['Great Victoria Desert', 128.0, -28.0],
  ['Nullarbor', 127.0, -31.5],
  ['Simpson Desert', 137.0, -25.0],
  ['Gibson Desert', 125.0, -24.0],
  ['Tanami Desert', 130.0, -21.0],
  ['Kimberley interior', 126.0, -17.0],
  ['Pilbara interior', 119.0, -22.0],
  ['Central WA', 120.0, -27.0],
  ['Lake Eyre', 137.5, -28.5],
  ['Flinders Ranges', 138.5, -31.5],
];

async function fetchCentre([name, lng, lat]) {
  const url =
    `${API_URL}?drone=${DRONE}&zones_mode=total&country=AU` +
    `&level=0,1,2,3,4,5,6,7,8,9&lng=${lng}&lat=${lat}` +
    `&search_radius=${SEARCH_RADIUS_M}`;
  const response = await fetch(url, {
    signal: AbortSignal.timeout(30_000),
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const doc = await response.json();
  if (!Array.isArray(doc?.areas)) throw new Error('no areas array');
  return { name, areas: doc.areas };
}

/** DJI's API times out when too many centres are queried at once, so
 * centres run in small batches with one retry each. */
const BATCH_SIZE = 8;
const RETRY_DELAY_MS = 1000;

async function fetchCentreWithRetry(centre, retries = 1) {
  try {
    return await fetchCentre(centre);
  } catch (error) {
    if (retries > 0) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
      return fetchCentreWithRetry(centre, retries - 1);
    }
    throw error;
  }
}

function main() {
  const outPath = join(dirname(fileURLToPath(import.meta.url)), 'dji-snapshot.json');
  const seen = new Map();
  let queried = 0;
  let failed = 0;
  let outside = 0;
  let invalid = 0;
  const failures = [];

  const processCentre = async (centre) => {
    try {
      const { name, areas } = await fetchCentreWithRetry(centre);
      queried += 1;
      for (const area of areas) {
        if (!area || typeof area !== 'object') {
          invalid += 1;
          continue;
        }
        const id = Number(area.area_id);
        if (!Number.isFinite(id)) {
          invalid += 1;
          continue;
        }
        if (seen.has(id)) continue;
        const lat = Number(area.lat);
        const lng = Number(area.lng);
        const radius = Number(area.radius);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(radius) || radius <= 0) {
          invalid += 1;
          continue;
        }
        if (!pointInAustralia(lng, lat)) {
          outside += 1;
          continue;
        }
        // DJI's own geometry for this zone: the sub-areas are the exact
        // shapes the DJI app draws. shape 1 carries polygon_points
        // (closed rings of [lon, lat]); shape 0 carries no polygon and
        // is a circle of the sub-area's radius about its centre. Each
        // sub-area carries DJI's own colour for its level and a height
        // (0 in every Australian sub-area seen 8 Dec 2026 — the API
        // carries no per-segment height variation here; see dji.mjs).
        // Only the fields the layer reads are kept.
        const subAreas = Array.isArray(area.sub_areas)
          ? area.sub_areas
              .map((sub) => {
                if (!sub || typeof sub !== 'object') return null;
                const subLat = Number(sub.lat);
                const subLng = Number(sub.lng);
                const subRadius = Number(sub.radius);
                if (
                  !Number.isFinite(subLat) ||
                  !Number.isFinite(subLng) ||
                  !Number.isFinite(subRadius) ||
                  subRadius <= 0
                )
                  return null;
                const rings = Array.isArray(sub.polygon_points)
                  ? sub.polygon_points
                      .map((ring) =>
                        Array.isArray(ring)
                          ? ring
                              .map((point) =>
                                Array.isArray(point) &&
                                Number.isFinite(Number(point[0])) &&
                                Number.isFinite(Number(point[1]))
                                  ? [Number(point[0]), Number(point[1])]
                                  : null,
                              )
                              .filter(Boolean)
                          : null,
                      )
                      .filter((ring) => ring && ring.length >= 4)
                  : [];
                return {
                  level: Number.isFinite(Number(sub.level))
                    ? Number(sub.level)
                    : -1,
                  color:
                    typeof sub.color === 'string' ? sub.color : null,
                  height: Number.isFinite(Number(sub.height))
                    ? Number(sub.height)
                    : 0,
                  shape: Number.isFinite(Number(sub.shape))
                    ? Number(sub.shape)
                    : -1,
                  lat: subLat,
                  lng: subLng,
                  radius: Math.round(subRadius),
                  rings,
                };
              })
              .filter(Boolean)
          : [];
        seen.set(id, {
          id,
          name: typeof area.name === 'string' ? area.name : `DJI zone ${id}`,
          level: Number.isFinite(Number(area.level)) ? Number(area.level) : -1,
          type: Number.isFinite(Number(area.type)) ? Number(area.type) : -1,
          lat,
          lng,
          radius: Math.round(radius),
          color: typeof area.color === 'string' ? area.color : null,
          shape: Number.isFinite(Number(area.shape)) ? Number(area.shape) : -1,
          subAreas,
        });
      }
      return { name, count: areas.length };
    } catch (error) {
      failed += 1;
      failures.push(`${centre[0]}: ${error.message}`);
      return null;
    }
  };

  const runBatches = async () => {
    for (let i = 0; i < AU_QUERY_CENTRES.length; i += BATCH_SIZE) {
      const batch = AU_QUERY_CENTRES.slice(i, i + BATCH_SIZE);
      await Promise.all(batch.map(processCentre));
    }
  };

  return runBatches().then(() => {
    const zones = [...seen.values()].sort((a, b) => b.radius - a.radius);
    const byLevel = {};
    for (const zone of zones) {
      byLevel[zone.level] = (byLevel[zone.level] ?? 0) + 1;
    }
    const snapshot = {
      generatedAt: new Date().toISOString(),
      source: 'DJI FlySafe GEO zones (https://www-api.dji.com/api/geo/areas)',
      sourceMap: 'https://www.dji.com/flysafe/geo-map',
      drone: DRONE,
      country: 'AU',
      searchRadiusM: SEARCH_RADIUS_M,
      scope: 'Australia-wide',
      queryCentres: AU_QUERY_CENTRES.length,
      queried,
      failedCentres: failed,
      failures,
      droppedOutsideAustralia: outside,
      droppedInvalid: invalid,
      zonesCount: zones.length,
      zonesByLevel: byLevel,
      clipNote:
        'Zones clipped to an Australia bounding box (lon 112.5-154, lat -44 to -10; see AU_CLIP_BOX in fetch-dji-snapshot.mjs). The box is approximate and for clipping only, not a legal boundary.',
      licenceNote:
        'DJI states no licence for this data. Shown for information only: DJI FlySafe zones are a safety layer, not the binding airspace. CASA publishes the rules that bind a pilot.',
      zones,
    };
    writeFileSync(outPath, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
    console.log(`Wrote ${outPath}`);
    console.log(
      `centres ${queried}/${AU_QUERY_CENTRES.length} ok, ${failed} failed, ` +
        `${zones.length} zones kept, ${outside} outside Australia, ${invalid} invalid`,
    );
    console.log(`by level: ${JSON.stringify(byLevel)}`);
    if (failures.length) console.log(`failures: ${failures.join('; ')}`);
  });
}

main().catch((error) => {
  console.error(`fetch-dji-snapshot failed: ${error.message}`);
  process.exit(1);
});
