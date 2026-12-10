import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  OPENAIP_ALTITUDE_BANDS,
  OPENAIP_BAND_VARIABLE_KEYS,
  OPENAIP_HATCH_ALPHA,
  OPENAIP_HATCH_TILE_DEG,
  OPENAIP_LABEL_COHORT_LIMIT,
  OPENAIP_LABEL_MAX_DISTANCE_M,
  OPENAIP_OUTLINE_ALPHA,
  OPENAIP_OUTLINE_WIDTH,
  OPENAIP_SHAPES_SET_ID,
  OPENAIP_SPECIAL_USE_COLOR,
  OpenaipFeedError,
  airfieldToOverlayEntry,
  airspaceBandColor,
  airspaceBandIndex,
  airspaceBandLabel,
  airspaceGroup,
  airspaceLabelled,
  airspaceToOverlayEntry,
  airspaceToShapeItems,
  computeTopmostFills,
  fetchOpenaipData,
  formatElevation,
  formatLimit,
  formatLimits,
  formatSnapshotDateLabel,
  hatchFill,
  hatchRepeatFor,
  isHeliport,
  isNotamActivated,
  isSpecialUseAirspace,
  limitFeet,
  openaipAirfieldShown,
  openaipAirfieldTypeName,
  openaipAirspaceShown,
  openaipAirspaceTypeName,
  openaipClassName,
  parseOpenaipAirfield,
  parseOpenaipAirspace,
  parseOpenaipEntryId,
  parseOpenaipSnapshot,
  pointInAirspace,
  specialUseAtPoint,
  specialUseDetail,
  specialUseToggleKey,
} from './openaip.mjs';

/**
 * Fixture: records verbatim from the live OpenAIP Australia exports
 * of 8 Dec 2026 (au_asp.geojson / au_apt.geojson, last-modified
 * 01:10 UTC), as compacted by fetch-openaip-snapshot.mjs. Only the
 * fields the layer reads are kept; rings are trimmed to five points
 * here (the live rings are 83, 118 and 99 points).
 */
const LIVE_DOC = {
  generatedAt: '2026-12-08T03:14:17.692Z',
  source: 'OpenAIP scheduled data exports (https://www.openaip.net/docs)',
  airspacesCount: 3,
  airfieldsCount: 2,
  airspaces: [
    {
      name: 'BRISBANE CTA C01 [H24]',
      icaoClass: 2,
      type: 26,
      lower: { value: 1000, unit: 1, datum: 1 },
      upper: { value: 1500, unit: 1, datum: 1 },
      rings: [
        [
          [153.1275, -27.22444],
          [153.06833, -27.23278],
          [153.00133, -27.35004],
          [153.05, -27.4],
          [153.1275, -27.22444],
        ],
      ],
    },
    {
      name: 'BRISBANE CONTROL ZONE A (C) [H24]',
      icaoClass: 2,
      type: 4,
      lower: { value: 0, unit: 1, datum: 0 },
      upper: { value: 700, unit: 1, datum: 1 },
      rings: [
        [
          [153.1, -27.35],
          [153.15, -27.35],
          [153.15, -27.4],
          [153.1, -27.4],
          [153.1, -27.35],
        ],
      ],
    },
    {
      name: 'D612A AMBERLEY [NOTAM]',
      icaoClass: 8,
      type: 2,
      lower: { value: 0, unit: 1, datum: 0 },
      upper: { value: 1500, unit: 1, datum: 1 },
      rings: [
        [
          [152.9, -27.6],
          [152.95, -27.6],
          [152.95, -27.65],
          [152.9, -27.65],
          [152.9, -27.6],
        ],
      ],
    },
  ],
  airfields: [
    {
      name: 'BRISBANE',
      icao: 'YBBN',
      type: 9,
      lon: 153.12611,
      lat: -27.38889,
      elevation: { value: 4, unit: 0 },
    },
    {
      name: 'ENOGGERA',
      icao: 'YENO',
      type: 7,
      lon: 152.97167,
      lat: -27.4275,
      elevation: { value: 68, unit: 0 },
    },
  ],
};

describe('parseOpenaipAirspace', () => {
  test('keeps a real Brisbane CTA band verbatim', () => {
    const airspace = parseOpenaipAirspace(LIVE_DOC.airspaces[0]);
    assert.equal(airspace.name, 'BRISBANE CTA C01 [H24]');
    assert.equal(airspace.icaoClass, 2);
    assert.equal(airspace.type, 26);
    assert.deepEqual(airspace.lower, { value: 1000, unit: 1, datum: 1 });
    assert.deepEqual(airspace.upper, { value: 1500, unit: 1, datum: 1 });
    assert.equal(airspace.rings.length, 1);
    assert.deepEqual(airspace.rings[0][0], [153.1275, -27.22444]);
  });

  test('rejects airspaces with no usable ring', () => {
    assert.equal(parseOpenaipAirspace(null), null);
    assert.equal(parseOpenaipAirspace({ name: 'X', rings: [] }), null);
    assert.equal(
      parseOpenaipAirspace({
        name: 'X',
        rings: [
          [
            [153.1, -27.3],
            [153.1, -27.3],
            [153.1, -27.3],
          ],
        ],
      }),
      null,
    );
  });

  test('drops a bad ring, keeps the airspace when another ring survives', () => {
    const airspace = parseOpenaipAirspace({
      name: 'X',
      icaoClass: 2,
      type: 26,
      lower: { value: 1000, unit: 1, datum: 1 },
      upper: { value: 1500, unit: 1, datum: 1 },
      rings: [
        [
          [153.1, -27.3],
          [153.1, -27.3],
        ],
        [
          [153.1, -27.3],
          [153.2, -27.3],
          [153.2, -27.4],
          [153.1, -27.4],
          [153.1, -27.3],
        ],
      ],
    });
    assert.equal(airspace.rings.length, 1);
  });
});

describe('parseOpenaipAirfield', () => {
  test('keeps Brisbane airport verbatim', () => {
    const field = parseOpenaipAirfield(LIVE_DOC.airfields[0]);
    assert.equal(field.name, 'BRISBANE');
    assert.equal(field.icao, 'YBBN');
    assert.equal(field.type, 9);
    assert.equal(field.lon, 153.12611);
    assert.equal(field.lat, -27.38889);
    assert.deepEqual(field.elevation, { value: 4, unit: 0 });
  });

  test('rejects airfields with no usable position', () => {
    assert.equal(parseOpenaipAirfield(null), null);
    assert.equal(parseOpenaipAirfield({ name: 'X' }), null);
    assert.equal(
      parseOpenaipAirfield({ name: 'X', lon: 153, lat: 200 }),
      null,
    );
  });
});

describe('parseOpenaipSnapshot', () => {
  test('parses the live fixture and keeps the snapshot date', () => {
    const parsed = parseOpenaipSnapshot(LIVE_DOC);
    assert.equal(parsed.airspaces.length, 3);
    assert.equal(parsed.airfields.length, 2);
    assert.equal(parsed.skippedAirspaces, 0);
    assert.equal(parsed.skippedAirfields, 0);
    assert.equal(parsed.generatedAt, '2026-12-08T03:14:17.692Z');
  });

  test('counts bad records in skipped and still renders the rest', () => {
    const parsed = parseOpenaipSnapshot({
      airspaces: [LIVE_DOC.airspaces[0], null, { name: 'X', rings: [] }],
      airfields: [LIVE_DOC.airfields[0], null],
    });
    assert.equal(parsed.airspaces.length, 1);
    assert.equal(parsed.skippedAirspaces, 2);
    assert.equal(parsed.airfields.length, 1);
    assert.equal(parsed.skippedAirfields, 1);
  });

  test('an empty or missing list parses to zero, not a throw', () => {
    assert.deepEqual(parseOpenaipSnapshot({}).airspaces, []);
    assert.deepEqual(parseOpenaipSnapshot(null).airfields, []);
  });
});

describe('OpenAIP enums (Core API schema, 8 Dec 2026)', () => {
  test('ICAO class 2 is C, 6 is G, 8 is Special Use Airspace', () => {
    assert.equal(openaipClassName(2), 'C');
    assert.equal(openaipClassName(6), 'G');
    assert.equal(openaipClassName(8), 'Special Use Airspace');
    assert.equal(openaipClassName(0), 'A');
  });

  test('type 26 is CTA, type 4 is CTR, type 2 is Danger', () => {
    assert.equal(openaipAirspaceTypeName(26), 'Control Area (CTA)');
    assert.equal(openaipAirspaceTypeName(4), 'Controlled Tower Region (CTR)');
    assert.equal(openaipAirspaceTypeName(2), 'Danger');
  });

  test('airfield type 9 is IFR, type 7 is Heliport Civil', () => {
    assert.equal(openaipAirfieldTypeName(9), 'Airport / Airfield IFR');
    assert.equal(openaipAirfieldTypeName(7), 'Heliport Civil');
    assert.equal(isHeliport(7), true);
    assert.equal(isHeliport(9), false);
  });

  test('an unknown class or type still gets a name, never a blank', () => {
    assert.match(openaipClassName(99), /99/);
    assert.equal(openaipAirspaceTypeName(99), 'Airspace');
    assert.equal(openaipAirfieldTypeName(99), 'Airfield');
  });
});

describe('limits', () => {
  test('formatLimit reads GND, feet AMSL and flight levels as returned', () => {
    assert.equal(formatLimit({ value: 0, unit: 1, datum: 0 }), 'GND');
    assert.equal(formatLimit({ value: 1000, unit: 1, datum: 1 }), '1,000 FT AMSL');
    assert.equal(formatLimit({ value: 180, unit: 6, datum: 2 }), 'FL180');
    assert.equal(formatLimit(null), 'unknown');
  });

  test('formatLimits joins a band the way Brisbane CTA C01 reads', () => {
    assert.equal(
      formatLimits(
        { value: 1000, unit: 1, datum: 1 },
        { value: 1500, unit: 1, datum: 1 },
      ),
      '1,000 FT AMSL – 1,500 FT AMSL',
    );
    assert.equal(
      formatLimits(
        { value: 0, unit: 1, datum: 0 },
        { value: 700, unit: 1, datum: 1 },
      ),
      'GND – 700 FT AMSL',
    );
  });

  test('limitFeet converts flight levels and metres for banding', () => {
    assert.equal(limitFeet({ value: 155, unit: 6, datum: 2 }), 15500);
    assert.equal(limitFeet({ value: 1000, unit: 1, datum: 1 }), 1000);
    assert.equal(Math.round(limitFeet({ value: 100, unit: 0, datum: 1 })), 328);
    assert.equal(limitFeet(null), null);
  });

  test('formatElevation reads metres as returned', () => {
    assert.equal(formatElevation({ value: 4, unit: 0 }), '4 m');
    assert.equal(formatElevation({ value: null, unit: 0 }), 'unknown');
  });
});

describe('altitude bands', () => {
  test('Brisbane CTA C01 (lower 1,000 FT) is the blue band', () => {
    const airspace = parseOpenaipAirspace(LIVE_DOC.airspaces[0]);
    assert.equal(airspaceBandColor(airspace), '#1E88E5');
    assert.equal(airspaceBandLabel(airspace), '1,000 – 2,500 FT');
  });

  test('Brisbane CTR A (lower GND) is the cyan band', () => {
    const airspace = parseOpenaipAirspace(LIVE_DOC.airspaces[1]);
    assert.equal(airspaceBandColor(airspace), '#00ACC1');
    assert.equal(airspaceBandLabel(airspace), 'GND – 1,000 FT');
  });

  test('a danger area is red at any altitude', () => {
    const airspace = parseOpenaipAirspace(LIVE_DOC.airspaces[2]);
    assert.equal(isSpecialUseAirspace(airspace), true);
    assert.equal(airspaceBandColor(airspace), OPENAIP_SPECIAL_USE_COLOR);
    assert.equal(airspaceBandLabel(airspace), 'Special use');
  });

  test('a high band (lower FL155) is pink, not DJI yellow or orange', () => {
    const airspace = parseOpenaipAirspace({
      name: 'BRISBANE CTA C11 [H24]',
      icaoClass: 2,
      type: 26,
      lower: { value: 155, unit: 6, datum: 2 },
      upper: { value: 180, unit: 6, datum: 2 },
      rings: [
        [
          [153.1, -27.3],
          [153.2, -27.3],
          [153.2, -27.4],
          [153.1, -27.4],
          [153.1, -27.3],
        ],
      ],
    });
    assert.equal(airspaceBandColor(airspace), '#D81B60');
    for (const band of OPENAIP_ALTITUDE_BANDS) {
      assert.notEqual(band.color, '#FFCC00');
      assert.notEqual(band.color, '#EE8815');
    }
    assert.notEqual(OPENAIP_SPECIAL_USE_COLOR, '#FFCC00');
    assert.notEqual(OPENAIP_SPECIAL_USE_COLOR, '#EE8815');
  });

  test('groups: CTA is controlled, danger is special, Class G is classG', () => {
    assert.equal(airspaceGroup(parseOpenaipAirspace(LIVE_DOC.airspaces[0])), 'controlled');
    assert.equal(airspaceGroup(parseOpenaipAirspace(LIVE_DOC.airspaces[2])), 'special');
    const classG = parseOpenaipAirspace({
      name: 'BOONAH QLD (YBOA) UNCR',
      icaoClass: 6,
      type: 13,
      lower: { value: 0, unit: 1, datum: 0 },
      upper: { value: 999, unit: 6, datum: 2 },
      rings: [
        [
          [152.9, -28.0],
          [153.0, -28.0],
          [153.0, -28.1],
          [152.9, -28.1],
          [152.9, -28.0],
        ],
      ],
    });
    assert.equal(airspaceGroup(classG), 'classG');
  });
});

describe('per-band toggles (8 Dec 2026, Jace: one click per colour / height band)', () => {
  const bandAirspace = (lowerFeet) =>
    parseOpenaipAirspace({
      name: 'X',
      icaoClass: 2,
      type: 26,
      lower: { value: lowerFeet, unit: 1, datum: 1 },
      upper: { value: lowerFeet + 500, unit: 1, datum: 1 },
      rings: [
        [
          [153.1, -27.3],
          [153.2, -27.3],
          [153.2, -27.4],
          [153.1, -27.4],
          [153.1, -27.3],
        ],
      ],
    });
  const specialAirspace = (type) =>
    parseOpenaipAirspace({
      name: 'Y',
      icaoClass: 8,
      type,
      lower: { value: 0, unit: 1, datum: 0 },
      upper: { value: 1500, unit: 1, datum: 1 },
      rings: [
        [
          [153.1, -27.3],
          [153.2, -27.3],
          [153.2, -27.4],
          [153.1, -27.4],
          [153.1, -27.3],
        ],
      ],
    });
  const allOn = () => ({
    showBand0: true,
    showBand1: true,
    showBand2: true,
    showBand3: true,
    showBand4: true,
    showBand5: true,
    showBand6: true,
    showRestricted: true,
    showDanger: true,
    showProhibited: true,
  });

  test('Brisbane CTA C01 (lower 1,000 FT) is band 1, the blue band', () => {
    const airspace = parseOpenaipAirspace(LIVE_DOC.airspaces[0]);
    assert.equal(airspaceBandIndex(airspace), 1);
    assert.equal(OPENAIP_ALTITUDE_BANDS[1].color, '#1E88E5');
    assert.equal(OPENAIP_BAND_VARIABLE_KEYS[1], 'showBand1');
  });

  test('Brisbane CTR A (lower GND) is band 0, the cyan band', () => {
    const airspace = parseOpenaipAirspace(LIVE_DOC.airspaces[1]);
    assert.equal(airspaceBandIndex(airspace), 0);
    assert.equal(OPENAIP_ALTITUDE_BANDS[0].color, '#00ACC1');
  });

  test('every band boundary lands in its band, and FL125+ is band 6 pink', () => {
    assert.equal(airspaceBandIndex(bandAirspace(0)), 0);
    assert.equal(airspaceBandIndex(bandAirspace(999)), 0);
    assert.equal(airspaceBandIndex(bandAirspace(1000)), 1);
    assert.equal(airspaceBandIndex(bandAirspace(2500)), 2);
    assert.equal(airspaceBandIndex(bandAirspace(4500)), 3);
    assert.equal(airspaceBandIndex(bandAirspace(6500)), 4);
    assert.equal(airspaceBandIndex(bandAirspace(8500)), 5);
    assert.equal(airspaceBandIndex(bandAirspace(12500)), 6);
    const fl155 = parseOpenaipAirspace({
      name: 'BRISBANE CTA C11 [H24]',
      icaoClass: 2,
      type: 26,
      lower: { value: 155, unit: 6, datum: 2 },
      upper: { value: 180, unit: 6, datum: 2 },
      rings: [
        [
          [153.1, -27.3],
          [153.2, -27.3],
          [153.2, -27.4],
          [153.1, -27.4],
          [153.1, -27.3],
        ],
      ],
    });
    assert.equal(airspaceBandIndex(fl155), 6);
    assert.equal(OPENAIP_ALTITUDE_BANDS[6].color, '#D81B60');
    assert.equal(OPENAIP_BAND_VARIABLE_KEYS.length, 7);
  });

  test('D629A GLASSHOUSE Danger is special, not a band — and its toggle is showDanger', () => {
    const danger = parseOpenaipAirspace({
      name: 'D629A GLASSHOUSE [NOTAM]',
      icaoClass: 8,
      type: 2,
      lower: { value: 0, unit: 1, datum: 0 },
      upper: { value: 1500, unit: 1, datum: 1 },
      rings: [
        [
          [152.9, -27.6],
          [152.95, -27.6],
          [152.95, -27.65],
          [152.9, -27.65],
          [152.9, -27.6],
        ],
      ],
    });
    assert.equal(airspaceBandIndex(danger), 'special');
    assert.equal(specialUseToggleKey(danger), 'showDanger');
    assert.equal(specialUseToggleKey(specialAirspace(1)), 'showRestricted');
    assert.equal(specialUseToggleKey(specialAirspace(3)), 'showProhibited');
    assert.equal(specialUseToggleKey(bandAirspace(1000)), null);
  });

  test('turning one band off hides only that band', () => {
    const vars = allOn();
    vars.showBand1 = false;
    assert.equal(
      openaipAirspaceShown(parseOpenaipAirspace(LIVE_DOC.airspaces[0]), vars),
      false,
    );
    assert.equal(
      openaipAirspaceShown(parseOpenaipAirspace(LIVE_DOC.airspaces[1]), vars),
      true,
    );
    assert.equal(openaipAirspaceShown(bandAirspace(12500), vars), true);
  });

  test('each special-use toggle hides only its own type', () => {
    const vars = allOn();
    vars.showDanger = false;
    assert.equal(openaipAirspaceShown(specialAirspace(2), vars), false);
    assert.equal(openaipAirspaceShown(specialAirspace(1), vars), true);
    assert.equal(openaipAirspaceShown(specialAirspace(3), vars), true);
    // A danger area is red at any altitude, so its band toggle
    // cannot hide it — only its type toggle can.
    vars.showBand0 = false;
    assert.equal(openaipAirspaceShown(specialAirspace(2), vars), false);
    assert.equal(openaipAirspaceShown(specialAirspace(1), vars), true);
  });

  test('a missing toggle key counts as on (old or partial variables still show)', () => {
    assert.equal(openaipAirspaceShown(bandAirspace(1000), {}), true);
    assert.equal(openaipAirspaceShown(specialAirspace(2), {}), true);
  });

  test('airfield vs heliport toggles split the markers', () => {
    const field = parseOpenaipAirfield(LIVE_DOC.airfields[0]); // BRISBANE, type 9
    const heliport = parseOpenaipAirfield(LIVE_DOC.airfields[1]); // ENOGGERA, type 7
    assert.equal(
      openaipAirfieldShown(field, { showAirfields: true, showHeliports: false }),
      true,
    );
    assert.equal(
      openaipAirfieldShown(heliport, { showAirfields: true, showHeliports: false }),
      false,
    );
    assert.equal(
      openaipAirfieldShown(field, { showAirfields: false, showHeliports: true }),
      false,
    );
    assert.equal(
      openaipAirfieldShown(heliport, { showAirfields: false, showHeliports: true }),
      true,
    );
  });
});

describe('airspaceToOverlayEntry', () => {
  test('a Brisbane CTA band becomes a label at its centroid with limits', () => {
    const airspace = parseOpenaipAirspace(LIVE_DOC.airspaces[0]);
    const entry = airspaceToOverlayEntry(airspace, 0);
    assert.equal(entry.id, 'openaip:0');
    assert.equal(entry.variant, 'label');
    assert.equal(entry.title, 'BRISBANE CTA C01 [H24]');
    assert.match(entry.micro, /Class C/);
    assert.match(entry.micro, /1,000 FT AMSL/);
    assert.equal(entry.meta, 'Control Area (CTA)');
    assert.equal(entry.accent, '#1E88E5');
    // Title-only label, 8 Dec 2026: no detail lines — they sized
    // the bar ~71 px tall without ever being painted — and the
    // label is zoom-gated. The band still rides in the
    // accessibility label.
    assert.deepEqual(entry.details, []);
    assert.equal(entry.maxDistance, OPENAIP_LABEL_MAX_DISTANCE_M);
    assert.equal(OPENAIP_LABEL_MAX_DISTANCE_M, 20000);
    assert.match(entry.accessibilityLabel, /altitude band/);
  });

  test('cohort limit covers every labelled airspace in the snapshot', async () => {
    // 8 Dec 2026: the host caps a source's paintable cohort at 256
    // by default and picks survivors by fixed hash — with 815
    // labelled airspaces that silently dropped 559 labels (Brisbane
    // CTR A/B, Oakey, Archerfield never painted anywhere). The cap
    // must stay at the host's 900 maximum so all 815 fit.
    assert.equal(OPENAIP_LABEL_COHORT_LIMIT, 900);
    const { readFile } = await import('node:fs/promises');
    const { fileURLToPath } = await import('node:url');
    const { dirname, join } = await import('node:path');
    const here = dirname(fileURLToPath(import.meta.url));
    const snapshot = JSON.parse(
      await readFile(join(here, 'openaip-snapshot.json'), 'utf8'),
    );
    const labelled = snapshot.airspaces.filter((a) =>
      airspaceLabelled(a),
    ).length;
    assert.equal(labelled, 815);
    assert.ok(
      OPENAIP_LABEL_COHORT_LIMIT >= labelled,
      `cohort limit ${OPENAIP_LABEL_COHORT_LIMIT} < labelled ${labelled}`,
    );
  });
});

describe('airspaceToShapeItems', () => {
  test('a topmost CTA band becomes one hatched polygon in its band colour', () => {
    const airspace = parseOpenaipAirspace(LIVE_DOC.airspaces[0]);
    const items = airspaceToShapeItems(airspace, 0, { filled: true });
    assert.equal(items.length, 1);
    const item = items[0];
    assert.equal(item.geometry.kind, 'polygon');
    assert.equal(item.geometry.rings[0].length, 5);
    assert.deepEqual(item.geometry.rings[0][0], { lon: 153.1275, lat: -27.22444 });
    // The fill is a hatch image in the band colour, not a solid fill.
    assert.equal(typeof item.fill, 'object');
    assert.match(item.fill.image.svg, /#1E88E5/);
    assert.match(item.fill.image.svg, /line/);
    assert.equal(item.fill.repeat.length, 2);
    // A hatch fill cannot use the overlay clamp target.
    assert.equal(item.clampTo, 'both');
    assert.equal(item.height, 'clampGround');
    assert.deepEqual(item.outline.slice(0, 3).map((v) => Math.round(v * 255)), [30, 136, 229]);
    assert.equal(item.outline[3], OPENAIP_OUTLINE_ALPHA);
    assert.equal(item.outlineWidth, OPENAIP_OUTLINE_WIDTH);
    assert.equal(item.meta.filled, true);
  });

  test('a non-topmost airspace draws outline-only: no fill, overlay clamp', () => {
    const airspace = parseOpenaipAirspace(LIVE_DOC.airspaces[0]);
    const items = airspaceToShapeItems(airspace, 0, { filled: false });
    assert.equal(items.length, 1);
    const item = items[0];
    assert.equal(item.fill, null);
    assert.equal(item.clampTo, 'overlay');
    assert.equal(item.outline[3], OPENAIP_OUTLINE_ALPHA);
    assert.equal(item.outlineWidth, OPENAIP_OUTLINE_WIDTH);
    assert.equal(item.meta.filled, false);
  });

  test('the shapes set id is the one the controller uses', () => {
    assert.equal(OPENAIP_SHAPES_SET_ID, 'qld-openaip-polygons');
  });
});

describe('topmost rule (stack fix, 8 Dec 2026)', () => {
  test('pointInAirspace reads a point inside CTA C01 and one outside it', () => {
    const airspace = parseOpenaipAirspace(LIVE_DOC.airspaces[0]);
    // The fixture ring is a small live extract around 153.06, -27.30;
    // the Brisbane point (153.117, -27.3842) falls outside it.
    assert.equal(pointInAirspace(153.06, -27.3, airspace), true);
    assert.equal(pointInAirspace(153.117, -27.3842, airspace), false);
    assert.equal(pointInAirspace(150.0, -27.0, airspace), false);
  });

  test('the three live fixture airspaces are all topmost: none covers another centroid', () => {
    const parsed = parseOpenaipSnapshot(LIVE_DOC);
    const { filled } = computeTopmostFills(parsed.airspaces);
    assert.deepEqual([...filled].sort(), [0, 1, 2]);
  });

  test('a big low airspace whose centroid falls inside a smaller higher-priority one loses its fill', () => {
    const big = parseOpenaipAirspace({
      name: 'BIG LOW',
      icaoClass: 2,
      type: 26,
      lower: { value: 0, unit: 1, datum: 0 },
      upper: { value: 4500, unit: 1, datum: 1 },
      rings: [
        [
          [153.0, -27.3],
          [153.3, -27.3],
          [153.3, -27.5],
          [153.0, -27.5],
          [153.0, -27.3],
        ],
      ],
    });
    const small = parseOpenaipAirspace({
      name: 'SMALL CTR',
      icaoClass: 2,
      type: 4,
      lower: { value: 0, unit: 1, datum: 0 },
      upper: { value: 700, unit: 1, datum: 1 },
      rings: [
        [
          [153.1, -27.35],
          [153.2, -27.35],
          [153.2, -27.45],
          [153.1, -27.45],
          [153.1, -27.35],
        ],
      ],
    });
    // Both have lower 0; the smaller area wins the tie, and the big
    // airspace's centroid (153.15, -27.4) sits inside the small one.
    const { filled } = computeTopmostFills([big, small]);
    assert.equal(filled.has(0), false);
    assert.equal(filled.has(1), true);
  });

  test('a special-use area outranks a lower controlled airspace over its centroid', () => {
    const cta = parseOpenaipAirspace({
      name: 'LOW CTA',
      icaoClass: 2,
      type: 26,
      lower: { value: 0, unit: 1, datum: 0 },
      upper: { value: 4500, unit: 1, datum: 1 },
      rings: [
        [
          [153.0, -27.3],
          [153.3, -27.3],
          [153.3, -27.5],
          [153.0, -27.5],
          [153.0, -27.3],
        ],
      ],
    });
    const danger = parseOpenaipAirspace({
      name: 'DANGER',
      icaoClass: 8,
      type: 2,
      lower: { value: 1000, unit: 1, datum: 1 },
      upper: { value: 1500, unit: 1, datum: 1 },
      rings: [
        [
          [153.1, -27.35],
          [153.2, -27.35],
          [153.2, -27.45],
          [153.1, -27.45],
          [153.1, -27.35],
        ],
      ],
    });
    // The danger area's lower limit is higher, but special-use
    // outranks controlled — and the CTA centroid sits inside it.
    const { filled } = computeTopmostFills([cta, danger]);
    assert.equal(filled.has(0), false);
    assert.equal(filled.has(1), true);
  });
});

describe('hatch fill', () => {
  test('hatchFill is one diagonal line in the band colour at the hatch alpha', () => {
    const fill = hatchFill('#1E88E5', OPENAIP_HATCH_ALPHA, [5, 5]);
    assert.match(fill.image.svg, /#1E88E5/);
    assert.match(fill.image.svg, /x1="0" y1="16" x2="16" y2="0"/);
    assert.match(fill.image.svg, new RegExp(`stroke-opacity="${OPENAIP_HATCH_ALPHA}"`));
    assert.deepEqual(fill.repeat, [5, 5]);
  });

  test('hatchRepeatFor sizes tiles to about OPENAIP_HATCH_TILE_DEG on the ground', () => {
    // Brisbane CTR A spans 0.05 deg each way: 0.05 / 0.005 = 10 tiles.
    const airspace = parseOpenaipAirspace(LIVE_DOC.airspaces[1]);
    assert.deepEqual(hatchRepeatFor(airspace), [10, 10]);
    assert.equal(OPENAIP_HATCH_TILE_DEG, 0.005);
  });
});

describe('airfieldToOverlayEntry', () => {
  test('Brisbane airport becomes a label with its ICAO code and elevation', () => {
    const field = parseOpenaipAirfield(LIVE_DOC.airfields[0]);
    const entry = airfieldToOverlayEntry(field, 0);
    assert.equal(entry.id, 'openaip-apt:0');
    assert.equal(entry.title, 'BRISBANE');
    assert.match(entry.micro, /YBBN/);
    assert.equal(entry.accent, '#0288D1');
    // Title-only label, 8 Dec 2026: no detail lines, zoom-gated;
    // the elevation rides in the accessibility label.
    assert.deepEqual(entry.details, []);
    assert.equal(entry.maxDistance, OPENAIP_LABEL_MAX_DISTANCE_M);
    assert.match(entry.accessibilityLabel, /elevation 4 m/);
  });

  test('a heliport carries the teal accent, not the airfield blue', () => {
    const field = parseOpenaipAirfield(LIVE_DOC.airfields[1]);
    const entry = airfieldToOverlayEntry(field, 1);
    assert.equal(entry.title, 'ENOGGERA');
    assert.match(entry.micro, /Heliport Civil/);
    assert.equal(entry.accent, '#00897B');
  });
});

describe('fetchOpenaipData', () => {
  const okFetch = async () => ({
    ok: true,
    json: async () => LIVE_DOC,
  });

  test('reads the snapshot through the injected fetch', async () => {
    const result = await fetchOpenaipData({ fetchImpl: okFetch });
    assert.equal(result.airspaces.length, 3);
    assert.equal(result.airfields.length, 2);
    assert.equal(result.generatedAt, '2026-12-08T03:14:17.692Z');
    assert.ok(result.fetchedAt instanceof Date);
  });

  test('a 404 becomes an http error, not a silent empty layer', async () => {
    const fetch404 = async () => ({ ok: false, status: 404 });
    await assert.rejects(fetchOpenaipData({ fetchImpl: fetch404 }), (error) => {
      assert.ok(error instanceof OpenaipFeedError);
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
    await assert.rejects(fetchOpenaipData({ fetchImpl: fetchBad }), (error) => {
      assert.ok(error instanceof OpenaipFeedError);
      assert.equal(error.kind, 'invalid');
      return true;
    });
  });

  test('a document with no airspace list becomes an invalid error', async () => {
    const fetchNoLists = async () => ({ ok: true, json: async () => ({}) });
    await assert.rejects(
      fetchOpenaipData({ fetchImpl: fetchNoLists }),
      (error) => {
        assert.ok(error instanceof OpenaipFeedError);
        assert.equal(error.kind, 'invalid');
        return true;
      },
    );
  });

  test('a network failure becomes a network error', async () => {
    const fetchDown = async () => {
      throw new Error('fetch failed');
    };
    await assert.rejects(fetchOpenaipData({ fetchImpl: fetchDown }), (error) => {
      assert.ok(error instanceof OpenaipFeedError);
      assert.equal(error.kind, 'network');
      return true;
    });
  });
});

describe('special-use detail panel (8 Dec 2026)', () => {
  // Fixtures: records verbatim from the live OpenAIP Australia
  // exports of 8 Dec 2026, as compacted by
  // fetch-openaip-snapshot.mjs — D612A from LIVE_DOC above, plus
  // R627 Greenbank; the Prohibited area is synthetic, because this
  // snapshot has none (0 Prohibited of 1,911 airspaces).
  const R627 = {
    name: 'R627 GREENBANK [NOTAM]',
    icaoClass: 8,
    type: 1,
    lower: { value: 0, unit: 1, datum: 0 },
    upper: { value: 2000, unit: 1, datum: 1 },
    rings: [
      [
        [152.95, -27.65],
        [153.0, -27.65],
        [153.0, -27.7],
        [152.95, -27.7],
        [152.95, -27.65],
      ],
    ],
  };
  const PROHIBITED = {
    name: 'P999 EXAMPLE',
    icaoClass: 8,
    type: 3,
    lower: { value: 0, unit: 1, datum: 0 },
    upper: { value: 5000, unit: 1, datum: 1 },
    rings: [
      [
        [153.2, -27.5],
        [153.25, -27.5],
        [153.25, -27.55],
        [153.2, -27.55],
        [153.2, -27.5],
      ],
    ],
  };
  const GENERATED_AT = '2026-12-08T03:14:17.692Z';

  test('a Danger area gets its name, type, limits and NOTAM line', () => {
    const detail = specialUseDetail(parseOpenaipAirspace(LIVE_DOC.airspaces[2]), {
      generatedAt: GENERATED_AT,
    });
    assert.equal(detail.name, 'D612A AMBERLEY [NOTAM]');
    assert.equal(detail.type, 2);
    assert.equal(detail.typeName, 'Danger');
    assert.equal(detail.limits, 'GND – 1,500 FT AMSL');
    assert.equal(detail.notamActive, true);
    assert.match(detail.notamLine, /NOTAM-activated/);
    assert.match(detail.meaning, /own risk/);
    assert.match(detail.meaning, /NOTAM/);
    assert.match(detail.sourceLine, /8 Dec 2026/);
  });

  test('the panel carries the not-authoritative wording itself', () => {
    const detail = specialUseDetail(parseOpenaipAirspace(LIVE_DOC.airspaces[2]), {
      generatedAt: GENERATED_AT,
    });
    assert.match(detail.liability, /not authoritative/);
    assert.match(detail.liability, /not certified/);
    assert.match(detail.liability, /must not be used for primary navigation/);
    assert.match(detail.liability, /AIP/);
    assert.match(detail.liability, /ERSA/);
    assert.match(detail.liability, /NOTAMs/);
    assert.match(detail.liability, /no liability/);
    assert.match(detail.liability, /8 Dec 2026/);
  });

  test('a Restricted area says permission is required', () => {
    const detail = specialUseDetail(parseOpenaipAirspace(R627), {
      generatedAt: GENERATED_AT,
    });
    assert.equal(detail.typeName, 'Restricted');
    assert.equal(detail.limits, 'GND – 2,000 FT AMSL');
    assert.equal(detail.notamActive, true);
    assert.match(detail.meaning, /permission/);
  });

  test('a Prohibited area works generically, with no NOTAM marker', () => {
    const detail = specialUseDetail(parseOpenaipAirspace(PROHIBITED), {
      generatedAt: GENERATED_AT,
    });
    assert.equal(detail.typeName, 'Prohibited');
    assert.equal(detail.limits, 'GND – 5,000 FT AMSL');
    assert.equal(detail.notamActive, false);
    assert.match(detail.notamLine, /No \[NOTAM\] marker/);
    assert.match(detail.meaning, /No entry/);
  });

  test('any other airspace gets no panel at all', () => {
    assert.equal(
      specialUseDetail(parseOpenaipAirspace(LIVE_DOC.airspaces[0]), {
        generatedAt: GENERATED_AT,
      }),
      null,
    );
    assert.equal(specialUseDetail(null), null);
  });

  test('the snapshot date reads in Brisbane time, never guessed', () => {
    assert.equal(formatSnapshotDateLabel(GENERATED_AT), '8 Dec 2026');
    assert.equal(formatSnapshotDateLabel(null), 'date unknown');
    assert.equal(formatSnapshotDateLabel('not a date'), 'date unknown');
  });

  test('NOTAM activation is the [NOTAM] tag in the name', () => {
    assert.equal(isNotamActivated({ name: 'D612A AMBERLEY [NOTAM]' }), true);
    assert.equal(isNotamActivated({ name: 'D612A AMBERLEY [notam]' }), true);
    assert.equal(
      isNotamActivated({ name: 'BRISBANE CTA C01 [H24]' }),
      false,
    );
    assert.equal(isNotamActivated({}), false);
    assert.equal(isNotamActivated(null), false);
  });

  test('a click on a point names the special-use area covering it', () => {
    const airspaces = parseOpenaipSnapshot(LIVE_DOC).airspaces;
    const hit = specialUseAtPoint(152.925, -27.625, airspaces);
    assert.equal(hit.airspace.name, 'D612A AMBERLEY [NOTAM]');
    assert.equal(hit.index, 2);
    assert.equal(specialUseAtPoint(153.5, -27.0, airspaces), null);
    assert.equal(specialUseAtPoint(Number.NaN, -27.6, airspaces), null);
  });

  test('where areas overlap, the most specific special-use area wins', () => {
    const bigDanger = parseOpenaipAirspace({
      name: 'D900 BIG [NOTAM]',
      icaoClass: 8,
      type: 2,
      lower: { value: 0, unit: 1, datum: 0 },
      upper: { value: 1500, unit: 1, datum: 1 },
      rings: [
        [
          [152.8, -27.5],
          [153.0, -27.5],
          [153.0, -27.7],
          [152.8, -27.7],
          [152.8, -27.5],
        ],
      ],
    });
    const smallRestricted = parseOpenaipAirspace({
      name: 'R901 SMALL [NOTAM]',
      icaoClass: 8,
      type: 1,
      lower: { value: 0, unit: 1, datum: 0 },
      upper: { value: 2000, unit: 1, datum: 1 },
      rings: [
        [
          [152.88, -27.58],
          [152.92, -27.58],
          [152.92, -27.62],
          [152.88, -27.62],
          [152.88, -27.58],
        ],
      ],
    });
    const cta = parseOpenaipAirspace(LIVE_DOC.airspaces[0]);
    const airspaces = [bigDanger, smallRestricted, cta];
    // Inside both special-use areas: the smaller Restricted wins.
    assert.equal(
      specialUseAtPoint(152.9, -27.6, airspaces).airspace.name,
      'R901 SMALL [NOTAM]',
    );
    // Inside only the big Danger: the Danger wins, never the CTA.
    assert.equal(
      specialUseAtPoint(152.85, -27.55, airspaces).airspace.name,
      'D900 BIG [NOTAM]',
    );
  });

  test('overlay label entry ids parse to their snapshot index', () => {
    assert.equal(parseOpenaipEntryId('openaip:12'), 12);
    assert.equal(parseOpenaipEntryId('openaip:0'), 0);
    assert.equal(parseOpenaipEntryId('openaip-apt:3'), null);
    assert.equal(parseOpenaipEntryId('openaip:'), null);
    assert.equal(parseOpenaipEntryId('openaip:abc'), null);
    assert.equal(parseOpenaipEntryId('dji:5'), null);
    assert.equal(parseOpenaipEntryId(null), null);
  });
});
