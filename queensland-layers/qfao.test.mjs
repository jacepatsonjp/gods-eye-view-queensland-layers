import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  QFAO_COLOR,
  QFAO_FILL_ALPHA,
  QFAO_FLOODCHECK_URL,
  QFAO_OUTLINE_ALPHA,
  QFAO_SHORT_WARNING,
  QfaoFeedError,
  describeQfaoResult,
  fetchQfaoData,
  formatQfaoCurrency,
  parseQfaoFeature,
  parseQfaoSnapshot,
  qfaoAtPoint,
  qfaoClickDetail,
  qfaoFeatureToShapeItems,
  qfaoPointInFeature,
} from './qfao.mjs';
import { OPENAIP_ALTITUDE_BANDS } from './openaip.mjs';

const snapshotDoc = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), 'qfao-snapshot.json'),
    'utf8',
  ),
);

// A small synthetic feature: one polygon, outer ring plus a hole.
const squareWithHole = {
  objectid: 1,
  sub_name: 'Test Creek',
  sub_number: '9999',
  qra_supply: 'Phase 2',
  sub_name2: 'TestSB',
  version: '2.0',
  currency: 1333497600000,
  polygons: [
    [
      [
        [150, -27],
        [151, -27],
        [151, -28],
        [150, -28],
        [150, -27],
      ],
      [
        [150.4, -27.4],
        [150.6, -27.4],
        [150.6, -27.6],
        [150.4, -27.6],
        [150.4, -27.4],
      ],
    ],
  ],
};

describe('QFAO flood layer', () => {
  test('the real snapshot parses: 118 features, none skipped, generated 9 Dec 2026', () => {
    const { features, skipped, generatedAt } = parseQfaoSnapshot(snapshotDoc);
    assert.equal(features.length, 118);
    assert.equal(skipped, 0);
    assert.equal(snapshotDoc.featuresCount, 118);
    assert.match(generatedAt, /^2026-12-09T/);
    assert.equal(snapshotDoc.scope, 'Queensland');
    assert.match(snapshotDoc.licence, /CC BY 4\.0/);
    assert.match(snapshotDoc.attribution, /State of Queensland 2025/);
  });

  test('the real snapshot geometry: 919 rings, 2,420,763 points, 72 MultiPolygons, 408 hole rings', () => {
    const { features } = parseQfaoSnapshot(snapshotDoc);
    let rings = 0;
    let points = 0;
    let multi = 0;
    let holes = 0;
    for (const feature of features) {
      if (feature.polygons.length > 1) multi += 1;
      for (const polygon of feature.polygons) {
        if (polygon.length > 1) holes += polygon.length - 1;
        for (const ring of polygon) {
          rings += 1;
          points += ring.length;
        }
      }
    }
    assert.equal(rings, 919);
    assert.equal(points, 2420763);
    assert.equal(multi, 72);
    assert.equal(holes, 408);
    assert.equal(snapshotDoc.ringCount, 919);
    assert.equal(snapshotDoc.ringPoints, 2420763);
    assert.equal(snapshotDoc.multiPolygonCount, 72);
    assert.equal(snapshotDoc.holeRingCount, 408);
  });

  test('every real feature carries a non-empty sub-basin name and number', () => {
    const { features } = parseQfaoSnapshot(snapshotDoc);
    for (const feature of features) {
      assert.equal(typeof feature.sub_name, 'string');
      assert.ok(feature.sub_name.trim().length > 0);
      assert.equal(typeof feature.sub_number, 'string');
      assert.ok(feature.sub_number.trim().length > 0);
    }
    assert.equal(snapshotDoc.unnamedFeatures, 0);
    assert.equal(snapshotDoc.unnumberedFeatures, 0);
  });

  test('qra_supply and sub_name2 are surveyed, carried, and their values recorded — Phase 1/2/3, "SB" code', () => {
    // Build time, 9 Dec 2026: qra_supply is "Phase 1", "Phase 2"
    // or "Phase 3" (the QRA supply phase — an internal label, not
    // displayed). sub_name2 is a short internal code, usually the
    // sub-basin name with spaces removed and "SB" appended — but
    // the derivation is inconsistent in the source itself, so the
    // survey counts the groups rather than asserting one rule:
    // 92 with the trailing "River" dropped ("Bowen River" →
    // "BowenSB"), 17 with the watercourse word kept ("Freshwater
    // Creek" → "FreshwaterCreekSB"), 9 exceptions (island names
    // with no "SB" at all, multi-name rivers, "MItchell River"
    // with the source's own capital-I typo). Its exact meaning is
    // not documented in the source, and it is not displayed.
    assert.deepEqual(snapshotDoc.qraSupplyValues, {
      'Phase 1': 25,
      'Phase 2': 40,
      'Phase 3': 53,
    });
    const { features } = parseQfaoSnapshot(snapshotDoc);
    let riverDropped = 0;
    let wordKept = 0;
    let exceptions = 0;
    for (const feature of features) {
      assert.match(feature.qra_supply, /^Phase [123]$/);
      assert.equal(feature.version, '2.0');
      // The split is by what the name ends with, not by which
      // guess matches first: a name with no trailing "River"
      // matches both guesses, so it must be classified by the
      // watercourse word it actually carries.
      const nospace = feature.sub_name.replace(/\s+/g, '') + 'SB';
      if (/\s+River$/i.test(feature.sub_name)) {
        const stem =
          feature.sub_name.replace(/\s+River$/i, '').replace(/\s+/g, '') +
          'SB';
        if (feature.sub_name2 === stem) riverDropped += 1;
        else exceptions += 1;
      } else if (feature.sub_name2 === nospace) {
        wordKept += 1;
      } else {
        exceptions += 1;
      }
    }
    assert.equal(riverDropped, 92);
    assert.equal(wordKept, 17);
    assert.equal(exceptions, 9);
    assert.equal(snapshotDoc.versionValues['2.0'], 118);
    assert.deepEqual(snapshotDoc.currencyRange, {
      min: '2012-04-04',
      max: '2013-10-17',
    });
    // Spot checks from the survey.
    const byName = Object.fromEntries(
      features.map((f) => [f.sub_name, f.sub_name2]),
    );
    assert.equal(byName['Bowen River'], 'BowenSB');
    assert.equal(byName['Freshwater Creek'], 'FreshwaterCreekSB');
    assert.equal(byName['Palm Island'], 'PalmIsland');
    assert.equal(byName['MItchell River'], 'MitchellSB');
  });

  test('parseQfaoFeature keeps polygons grouped and drops bad rings without fixing them up', () => {
    const parsed = parseQfaoFeature(squareWithHole);
    assert.equal(parsed.polygons.length, 1);
    assert.equal(parsed.polygons[0].length, 2);
    assert.equal(parsed.sub_name, 'Test Creek');
    assert.equal(parsed.sub_number, '9999');
    // A ring with too few distinct corners is dropped, not fixed.
    const badRing = {
      ...squareWithHole,
      polygons: [
        [
          [
            [150, -27],
            [150, -27],
            [150, -27],
            [150, -27],
          ],
        ],
      ],
    };
    assert.equal(parseQfaoFeature(badRing), null);
    // No polygons at all is not a feature.
    assert.equal(parseQfaoFeature({ ...squareWithHole, polygons: [] }), null);
    assert.equal(parseQfaoFeature(null), null);
    // Out-of-range points are dropped from the ring; the ring
    // survives if three distinct corners remain.
    const wild = {
      ...squareWithHole,
      polygons: [
        [
          [
            [150, -27],
            [151, -27],
            [151, -28],
            [999, -28],
            [150, -28],
            [150, -27],
          ],
        ],
      ],
    };
    const wildParsed = parseQfaoFeature(wild);
    assert.equal(wildParsed.polygons[0][0].length, 5);
  });

  test('one shape item per ring: a MultiPolygon and its holes are never dropped', () => {
    const parsed = parseQfaoFeature(squareWithHole);
    const items = qfaoFeatureToShapeItems(parsed, 7);
    // Outer ring + hole ring = two items, each one ring.
    assert.equal(items.length, 2);
    assert.equal(items[0].id, 'qfao:7:p0r0');
    assert.equal(items[1].id, 'qfao:7:p0r1');
    for (const item of items) {
      assert.equal(item.geometry.kind, 'polygon');
      assert.equal(item.geometry.rings.length, 1);
      assert.equal(item.height, 'clampGround');
      assert.equal(item.clampTo, 'overlay');
      assert.equal(item.meta.name, 'Test Creek');
    }
    // Fill 0.35, outline 0.9, flood blue.
    assert.deepEqual(items[0].fill.slice(0, 3), [0x15 / 255, 0x65 / 255, 0xc0 / 255]);
    assert.equal(items[0].fill[3], QFAO_FILL_ALPHA);
    assert.equal(items[0].outline[3], QFAO_OUTLINE_ALPHA);
    // A two-polygon feature draws both parts.
    const twoPart = parseQfaoFeature({
      ...squareWithHole,
      polygons: [
        squareWithHole.polygons[0].slice(0, 1),
        [
          [
            [152, -27],
            [153, -27],
            [153, -28],
            [152, -28],
            [152, -27],
          ],
        ],
      ],
    });
    assert.equal(qfaoFeatureToShapeItems(twoPart, 3).length, 2);
  });

  test('the flood blue reads differently from every OpenAIP colour', () => {
    // Confirmed at build time against the OpenAIP palette: the
    // flood blue must not match any band, airfield, heliport or
    // special-use colour, or a flood fill would read as airspace.
    const openaipColours = new Set([
      ...OPENAIP_ALTITUDE_BANDS.map((band) => band.color),
      '#0288D1', // airfields
      '#00897B', // heliports
      '#E53935', // special-use
    ]);
    assert.equal(openaipColours.has(QFAO_COLOR), false);
    assert.equal(QFAO_COLOR, '#1565C0');
  });

  test('point-in-feature honours holes: inside the outer ring counts, inside a hole does not', () => {
    const parsed = parseQfaoFeature(squareWithHole);
    assert.equal(qfaoPointInFeature(150.2, -27.2, parsed), true);
    assert.equal(qfaoPointInFeature(150.5, -27.5, parsed), false);
    assert.equal(qfaoPointInFeature(149, -27.5, parsed), false);
  });

  test('qfaoAtPoint returns the smallest basin where two overlap', () => {
    const big = parseQfaoFeature(squareWithHole);
    const small = parseQfaoFeature({
      ...squareWithHole,
      sub_name: 'Small Creek',
      polygons: [
        [
          [
            [150.1, -27.1],
            [150.3, -27.1],
            [150.3, -27.3],
            [150.1, -27.3],
            [150.1, -27.1],
          ],
        ],
      ],
    });
    const hit = qfaoAtPoint(150.2, -27.2, [big, small]);
    assert.equal(hit.feature.sub_name, 'Small Creek');
    assert.equal(hit.index, 1);
    assert.equal(qfaoAtPoint(149, -27, [big, small]), null);
    assert.equal(qfaoAtPoint(150.2, -27.2, []), null);
  });

  test('the click detail carries name, number, version and currency — and never the supply-phase or "SB" fields', () => {
    const parsed = parseQfaoFeature(squareWithHole);
    const detail = qfaoClickDetail(parsed, {
      generatedAt: '2026-12-09T08:07:00.000Z',
    });
    assert.equal(detail.name, 'Test Creek');
    assert.equal(detail.typeName, 'Floodplain');
    assert.equal(detail.subNumber, 'No. 9999');
    assert.equal(detail.versionLine, 'Version 2.0 · currency 4 Apr 2012');
    assert.equal(detail.meaning, QFAO_SHORT_WARNING);
    assert.match(detail.meaning, /broad estimate/);
    assert.match(detail.meaning, /does not show flood depth/);
    assert.match(detail.sourceLine, /Queensland Floodplain Assessment Overlay/);
    assert.match(detail.sourceLine, /snapshot 9 Dec 2026/);
    assert.match(detail.sourceLine, /State of Queensland 2025, CC BY 4\.0/);
    assert.match(detail.liability, /Do not decide whether a property floods/);
    assert.deepEqual(detail.link, {
      href: QFAO_FLOODCHECK_URL,
      text: 'Check FloodCheck Queensland',
    });
    assert.equal(QFAO_FLOODCHECK_URL, 'https://floodcheck.information.qld.gov.au');
    // qra_supply and sub_name2 are carried in the snapshot, never
    // displayed: no "Phase" and no "SB" anywhere in the detail.
    assert.equal(JSON.stringify(detail).includes('Phase'), false);
    assert.equal(JSON.stringify(detail).includes('TestSB'), false);
  });

  test('formatQfaoCurrency formats the epoch-ms currency, and unknown stays unknown', () => {
    assert.equal(formatQfaoCurrency(1333497600000), '4 Apr 2012');
    assert.equal(formatQfaoCurrency(null), 'unknown');
    assert.equal(formatQfaoCurrency(undefined), 'unknown');
    assert.equal(formatQfaoCurrency('garbage'), 'unknown');
  });

  test('the status line carries the count from the file, the source and the snapshot date', () => {
    const text = describeQfaoResult({
      features: new Array(118).fill(null),
      generatedAt: '2026-12-09T08:07:00.000Z',
      fetchedAt: new Date('2026-12-09T16:00:00+10:00'),
    });
    assert.match(text, /^118 sub-basins · QFAO snapshot 9 Dec 2026/);
    assert.match(text, /State of Queensland 2025, CC BY 4\.0/);
    // The checked time is formatted in the runtime's own timezone
    // (UTC here, AEST on the Claw), so only its shape is asserted.
    assert.match(text, /checked \d{1,2}:\d{2} [ap]m/);
    const one = describeQfaoResult({
      features: [null],
      generatedAt: null,
      fetchedAt: new Date('2026-12-09T16:00:00+10:00'),
    });
    assert.match(one, /^1 sub-basin · QFAO snapshot, date unknown/);
  });

  test('fetchQfaoData reads the bundled snapshot and reports its error kinds', async () => {
    const doc = {
      generatedAt: '2026-12-09T08:07:00.000Z',
      features: [squareWithHole],
    };
    const ok = await fetchQfaoData({
      fetchImpl: async () => ({
        ok: true,
        json: async () => doc,
      }),
    });
    assert.equal(ok.features.length, 1);
    assert.equal(ok.features[0].sub_name, 'Test Creek');
    assert.equal(ok.generatedAt, '2026-12-09T08:07:00.000Z');
    assert.ok(ok.fetchedAt instanceof Date);

    await assert.rejects(
      fetchQfaoData({
        fetchImpl: async () => ({ ok: false, status: 404 }),
      }),
      (error) => error instanceof QfaoFeedError && error.kind === 'http',
    );
    await assert.rejects(
      fetchQfaoData({
        fetchImpl: async () => ({
          ok: true,
          json: async () => ({ features: 'nope' }),
        }),
      }),
      (error) => error instanceof QfaoFeedError && error.kind === 'invalid',
    );
    await assert.rejects(
      fetchQfaoData({
        fetchImpl: async () => {
          throw new Error('down');
        },
      }),
      (error) => error instanceof QfaoFeedError && error.kind === 'network',
    );
    await assert.rejects(
      fetchQfaoData({ fetchImpl: null }),
      (error) => error instanceof QfaoFeedError && error.kind === 'network',
    );
  });
});
