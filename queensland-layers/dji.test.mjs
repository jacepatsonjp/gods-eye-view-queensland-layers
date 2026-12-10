import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DJI_LABEL_COHORT_LIMIT,
  DJI_LABEL_MAX_DISTANCE_M,
  DJI_LABEL_SOURCES,
  DJI_LEVELS,
  DJI_OVERLAY_SOURCE_ID,
  DJI_SHAPES_SET_ID,
  DJI_ZONE_FILL_ALPHA,
  DJI_ZONE_OUTLINE_ALPHA,
  DjiFeedError,
  djiLabelGroupOf,
  djiLevelInfo,
  djiTypeName,
  fetchDjiZones,
  formatRadius,
  parseDjiSnapshot,
  parseDjiSubArea,
  parseDjiZone,
  partitionDjiLabelEntries,
  zoneToOverlayEntry,
  zoneToShapeItems,
} from './dji.mjs';

/**
 * Fixture: three zones verbatim from the live DJI FlySafe API fetch of
 * 8 Dec 2026 (Brisbane International, Gold Coast Airport, Brisbane
 * Correctional Centre). Only the fields the layer reads are kept.
 */
const LIVE_DOC = {
  generatedAt: '2026-12-08T00:00:00.000Z',
  source: 'DJI FlySafe GEO zones (https://www-api.dji.com/api/geo/areas)',
  zonesCount: 3,
  zones: [
    {
      id: 30282954,
      name: 'Brisbane International Airport',
      level: 0,
      type: 10,
      lat: -27.392995,
      lng: 153.119598,
      radius: 8556,
    },
    {
      id: 30282953,
      name: 'Brisbane International Airport',
      level: 3,
      type: 10,
      lat: -27.392995,
      lng: 153.119598,
      radius: 6551,
    },
    {
      id: 40001223,
      name: 'Brisbane Correctional Centre',
      level: 3,
      type: 1,
      lat: -27.5855,
      lng: 152.921,
      radius: 884,
    },
  ],
};

describe('parseDjiZone', () => {
  test('keeps a real Brisbane zone verbatim', () => {
    const zone = parseDjiZone(LIVE_DOC.zones[0]);
    assert.equal(zone.id, 30282954);
    assert.equal(zone.name, 'Brisbane International Airport');
    assert.equal(zone.level, 0);
    assert.equal(zone.type, 10);
    assert.equal(zone.lat, -27.392995);
    // The snapshot writes `lng`; the record normalises it to `lon`.
    assert.equal(zone.lon, 153.119598);
    assert.equal(zone.radius, 8556);
  });

  test('rejects zones with no usable position or radius', () => {
    assert.equal(parseDjiZone(null), null);
    assert.equal(parseDjiZone({ id: 1, lat: -27, lng: 153 }), null);
    assert.equal(
      parseDjiZone({ id: 1, lat: -27, lng: 153, radius: 0 }),
      null,
    );
    assert.equal(
      parseDjiZone({ id: 1, lat: -27, lng: 153, radius: -5 }),
      null,
    );
    assert.equal(
      parseDjiZone({ id: 1, lat: 200, lng: 153, radius: 100 }),
      null,
    );
  });

  test('names an unnamed zone by its DJI id', () => {
    const zone = parseDjiZone({ id: 9, lat: -27, lng: 153, radius: 100 });
    assert.equal(zone.name, 'DJI zone 9');
  });
});

describe('parseDjiSnapshot', () => {
  test('parses the live fixture and keeps the snapshot date', () => {
    const { zones, skipped, generatedAt } = parseDjiSnapshot(LIVE_DOC);
    assert.equal(zones.length, 3);
    assert.equal(skipped, 0);
    assert.equal(generatedAt, '2026-12-08T00:00:00.000Z');
  });

  test('counts bad zones in skipped and still renders the rest', () => {
    const { zones, skipped } = parseDjiSnapshot({
      generatedAt: null,
      zones: [LIVE_DOC.zones[0], null, { id: 2 }],
    });
    assert.equal(zones.length, 1);
    assert.equal(skipped, 2);
  });

  test('an empty or missing zone list parses to zero zones, not a throw', () => {
    assert.deepEqual(parseDjiSnapshot({}).zones, []);
    assert.deepEqual(parseDjiSnapshot(null).zones, []);
  });
});

describe('DJI levels and types', () => {
  test('level 0 is Warning Zones and level 3 is Enhanced Warning Zones', () => {
    assert.equal(djiLevelInfo(0).name, 'Warning Zones');
    assert.equal(djiLevelInfo(3).name, 'Enhanced Warning Zones');
    assert.equal(DJI_LEVELS[2].name, 'Restricted Zones');
  });

  test('type 10 is Airport and type 1 is Special Zone', () => {
    assert.equal(djiTypeName(10), 'Airport');
    assert.equal(djiTypeName(1), 'Special Zone');
  });

  test('an unknown level still gets a name, never a blank', () => {
    assert.match(djiLevelInfo(99).name, /99/);
  });
});

describe('formatRadius', () => {
  test('kilometres above 1 km, metres below', () => {
    assert.equal(formatRadius(8556), '8.6 km');
    assert.equal(formatRadius(884), '884 m');
    assert.equal(formatRadius(1000), '1 km');
  });
});

describe('zoneToOverlayEntry', () => {
  test('a Brisbane zone becomes a title-only label at its centre, zoom-gated like OpenAIP', () => {
    const zone = parseDjiZone(LIVE_DOC.zones[0]);
    const entry = zoneToOverlayEntry(zone);
    assert.equal(entry.id, 'dji:30282954');
    assert.equal(entry.variant, 'label');
    assert.equal(entry.title, 'Brisbane International Airport');
    assert.match(entry.micro, /Warning Zones/);
    assert.match(entry.micro, /8\.6 km/);
    assert.equal(entry.meta, 'Airport');
    assert.equal(entry.accent, '#FFCC00');
    assert.equal(entry.priority, 8556);
    assert.deepEqual(entry.position(), { lon: 153.119598, lat: -27.392995 });
    // Title-only, 9 Dec 2026 (Jace): the host's label measurer
    // sizes the bar from every detail line — the old four lines
    // made a ~71 px tall, ~600 px wide bar for one line of text.
    // With no details the bar is the app's own 19 px label
    // standard, the same as the OpenAIP labels.
    assert.deepEqual(entry.details, []);
    // Zoom gate, same value as OpenAIP's: the host fades the label
    // out itself, full below 14,000 m, gone at 20,000 m — gone by
    // 25,000 m camera height, readable at 10,000 m.
    assert.equal(entry.maxDistance, DJI_LABEL_MAX_DISTANCE_M);
    assert.equal(entry.maxDistance, 20000);
    // The level, type and radius ride in micro and the
    // accessibility label instead — the plain-label path measures
    // neither, so they cost the bar nothing.
    assert.match(entry.micro, /Airport/);
    assert.match(entry.accessibilityLabel, /Warning Zones/);
    assert.match(entry.accessibilityLabel, /Airport/);
  });

  test('a prison zone carries its level colour, not the airport yellow', () => {
    const zone = parseDjiZone(LIVE_DOC.zones[2]);
    const entry = zoneToOverlayEntry(zone);
    // DJI's own API colour for level 3 is #EE8815 (the old #FF7900
    // came from a third-party level table, not from DJI).
    assert.equal(entry.accent, '#EE8815');
    assert.equal(entry.meta, 'Special Zone');
    assert.match(entry.micro, /Enhanced Warning Zones/);
  });
});

describe('partitionDjiLabelEntries', () => {
  test('levels map to the same groups the band toggles switch', () => {
    assert.equal(djiLabelGroupOf(0), 'warning');
    assert.equal(djiLabelGroupOf(3), 'enhanced');
    assert.equal(djiLabelGroupOf(2), 'restricted');
    // Unknown levels default to Warning, matching djiLevelShown,
    // which shows an unknown level rather than hiding it.
    assert.equal(djiLabelGroupOf(99), 'warning');
  });

  test('the three-zone fixture splits into one source per group', () => {
    const zones = parseDjiSnapshot(LIVE_DOC).zones;
    const partitions = partitionDjiLabelEntries(zones);
    assert.deepEqual(
      partitions.map((p) => [p.sourceId, p.group, p.entries.length]),
      [
        ['qld-dji', 'warning', 1],
        ['qld-dji-enhanced', 'enhanced', 2],
      ],
    );
    // No Restricted zones in the fixture, so no Restricted source.
    assert.equal(
      partitions.some((p) => p.group === 'restricted'),
      false,
    );
  });

  test('a group over the 900 cap chunks in snapshot order, never dropped', () => {
    const makeZone = (id) => ({
      id,
      name: `Zone ${id}`,
      level: 0,
      type: 10,
      lat: -27,
      lon: 153,
      radius: 100,
    });
    const zones = Array.from({ length: 901 }, (_, i) => makeZone(1000 + i));
    const partitions = partitionDjiLabelEntries(zones);
    assert.equal(partitions.length, 2);
    assert.equal(partitions[0].sourceId, DJI_LABEL_SOURCES.warning);
    assert.equal(partitions[0].entries.length, DJI_LABEL_COHORT_LIMIT);
    assert.equal(partitions[1].sourceId, `${DJI_LABEL_SOURCES.warning}-2`);
    assert.equal(partitions[1].entries.length, 1);
    assert.equal(
      partitions[0].entries.length + partitions[1].entries.length,
      901,
    );
  });

  test('the 8 Dec 2026 snapshot: 1,225 zones fit as 715 + 510, every label gated and title-only', () => {
    const doc = JSON.parse(
      readFileSync(new URL('./dji-snapshot.json', import.meta.url), 'utf8'),
    );
    const { zones } = parseDjiSnapshot(doc);
    assert.equal(zones.length, 1225);
    const partitions = partitionDjiLabelEntries(zones);
    assert.deepEqual(
      partitions.map((p) => [p.sourceId, p.entries.length]),
      [
        [DJI_OVERLAY_SOURCE_ID, 715],
        [DJI_LABEL_SOURCES.enhanced, 510],
      ],
    );
    // The Warning group keeps the original source id, so existing
    // diagnostics keep reading it.
    assert.equal(partitions[0].sourceId, 'qld-dji');
    for (const partition of partitions) {
      assert.ok(partition.entries.length <= DJI_LABEL_COHORT_LIMIT);
      for (const entry of partition.entries) {
        assert.deepEqual(entry.details, []);
        assert.equal(entry.maxDistance, DJI_LABEL_MAX_DISTANCE_M);
      }
    }
    const total = partitions.reduce((n, p) => n + p.entries.length, 0);
    assert.equal(total, 1225);
  });
});

describe('parseDjiSubArea', () => {
  // One approach splay of Brisbane International, verbatim shape
  // from the live API: an elongated polygon north of the field.
  const splay = {
    level: 3,
    color: '#EE8815',
    height: 0,
    shape: 1,
    lat: -27.27644,
    lng: 153.17197,
    radius: 5557,
    rings: [
      [
        [153.15, -27.25],
        [153.2, -27.25],
        [153.2, -27.3],
        [153.15, -27.3],
        [153.15, -27.25],
      ],
    ],
  };

  test('keeps a polygon sub-area verbatim, rings closed', () => {
    const sub = parseDjiSubArea(splay);
    assert.equal(sub.level, 3);
    assert.equal(sub.color, '#EE8815');
    assert.equal(sub.height, 0);
    assert.equal(sub.shape, 1);
    assert.equal(sub.rings.length, 1);
    assert.deepEqual(sub.rings[0][0], sub.rings[0][sub.rings[0].length - 1]);
  });

  test('keeps a circle sub-area (shape 0, no rings) with its radius', () => {
    const sub = parseDjiSubArea({
      level: 3,
      color: '#EE8815',
      height: 0,
      shape: 0,
      lat: -27.137572,
      lng: 153.364422,
      radius: 457,
      rings: [],
    });
    assert.equal(sub.shape, 0);
    assert.deepEqual(sub.rings, []);
    assert.equal(sub.radius, 457);
  });

  test('drops a ring with too few distinct corners, keeps the sub-area', () => {
    const sub = parseDjiSubArea({
      ...splay,
      rings: [
        [
          [153.15, -27.25],
          [153.15, -27.25],
          [153.15, -27.25],
        ],
      ],
    });
    assert.deepEqual(sub.rings, []);
  });

  test('rejects a sub-area with no usable position or radius', () => {
    assert.equal(parseDjiSubArea(null), null);
    assert.equal(parseDjiSubArea({ lat: -27, lng: 153 }), null);
    assert.equal(
      parseDjiSubArea({ lat: -27, lng: 153, radius: 0 }),
      null,
    );
  });
});

describe('zoneToShapeItems', () => {
  const splayZone = parseDjiZone({
    id: 30282952,
    name: 'Brisbane International Airport',
    level: 3,
    type: 10,
    lat: -27.392995,
    lng: 153.119598,
    radius: 6000,
    subAreas: [
      {
        level: 3,
        color: '#EE8815',
        height: 0,
        shape: 1,
        lat: -27.27644,
        lng: 153.17197,
        radius: 5557,
        rings: [
          [
            [153.15, -27.25],
            [153.2, -27.25],
            [153.2, -27.3],
            [153.15, -27.3],
            [153.15, -27.25],
          ],
        ],
      },
      {
        level: 3,
        color: '#EE8815',
        height: 0,
        shape: 0,
        lat: -27.137572,
        lng: 153.364422,
        radius: 457,
        rings: [],
      },
    ],
  });

  test('a polygon sub-area becomes a polygon shape in DJI orange', () => {
    const items = zoneToShapeItems(splayZone);
    assert.equal(items.length, 2);
    const poly = items[0];
    assert.equal(poly.geometry.kind, 'polygon');
    assert.equal(poly.geometry.rings[0].length, 5);
    assert.deepEqual(poly.geometry.rings[0][0], { lon: 153.15, lat: -27.25 });
    // DJI's own #EE8815 at the fill alpha, outline nearly opaque.
    assert.deepEqual(poly.fill.slice(0, 3).map((v) => Math.round(v * 255)), [238, 136, 21]);
    assert.equal(poly.fill[3], DJI_ZONE_FILL_ALPHA);
    assert.equal(poly.outline[3], DJI_ZONE_OUTLINE_ALPHA);
    assert.equal(poly.height, 'clampGround');
    assert.equal(poly.clampTo, 'overlay');
  });

  test('a circle sub-area becomes an ellipse of its radius', () => {
    const items = zoneToShapeItems(splayZone);
    const circle = items[1];
    assert.equal(circle.geometry.kind, 'ellipse');
    assert.equal(circle.geometry.semiMajor, 457);
    assert.equal(circle.geometry.semiMinor, 457);
    assert.deepEqual(circle.geometry.center, { lon: 153.364422, lat: -27.137572 });
  });

  test('a zone with no usable sub-areas falls back to one circle', () => {
    const zone = parseDjiZone(LIVE_DOC.zones[0]);
    const items = zoneToShapeItems(zone);
    assert.equal(items.length, 1);
    assert.equal(items[0].geometry.kind, 'ellipse');
    assert.equal(items[0].geometry.semiMajor, 8556);
    assert.equal(items[0].id, 'dji:30282954:circle');
  });

  test('the shapes set id is the one the controller uses', () => {
    assert.equal(DJI_SHAPES_SET_ID, 'qld-dji-polygons');
  });
});

describe('fetchDjiZones', () => {
  const okFetch = async () => ({
    ok: true,
    json: async () => LIVE_DOC,
  });

  test('reads the snapshot through the injected fetch', async () => {
    const result = await fetchDjiZones({ fetchImpl: okFetch });
    assert.equal(result.zones.length, 3);
    assert.equal(result.generatedAt, '2026-12-08T00:00:00.000Z');
    assert.ok(result.fetchedAt instanceof Date);
  });

  test('a 404 becomes an http error, not a silent empty layer', async () => {
    const fetch404 = async () => ({ ok: false, status: 404 });
    await assert.rejects(fetchDjiZones({ fetchImpl: fetch404 }), (error) => {
      assert.ok(error instanceof DjiFeedError);
      assert.equal(error.kind, 'http');
      return true;
    });
  });

  test('a body that is not JSON becomes an invalid error', async () => {
    const fetchBad = async () => ({
      ok: true,
      json: async () => {
        throw new SyntaxError('bad json');
      },
    });
    await assert.rejects(fetchDjiZones({ fetchImpl: fetchBad }), (error) => {
      assert.ok(error instanceof DjiFeedError);
      assert.equal(error.kind, 'invalid');
      return true;
    });
  });

  test('a document with no zones array becomes an invalid error', async () => {
    const fetchNoZones = async () => ({ ok: true, json: async () => ({}) });
    await assert.rejects(
      fetchDjiZones({ fetchImpl: fetchNoZones }),
      (error) => {
        assert.ok(error instanceof DjiFeedError);
        assert.equal(error.kind, 'invalid');
        return true;
      },
    );
  });

  test('a network failure becomes a network error', async () => {
    const fetchDown = async () => {
      throw new Error('fetch failed');
    };
    await assert.rejects(fetchDjiZones({ fetchImpl: fetchDown }), (error) => {
      assert.ok(error instanceof DjiFeedError);
      assert.equal(error.kind, 'network');
      return true;
    });
  });
});
