import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  STATE_BORDERS_SHAPES_SET_ID,
  STATE_BORDER_COLOR,
  STATE_BORDER_NAMES,
  STATE_BORDER_OUTLINE_WIDTH,
  StateBordersError,
  fetchStateBorders,
  parseStateBorderFeature,
  parseStateBordersSnapshot,
  stateBorderForName,
  stateBorderToShapeItems,
  stateBordersToShapeItems,
} from './states.mjs';

const snapshotDoc = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), 'states-snapshot.json'),
    'utf8',
  ),
);

describe('state borders', () => {
  test('the real snapshot parses: 11 Australian features, 102 rings, 15,852 ring points', () => {
    const parsed = parseStateBordersSnapshot(snapshotDoc);
    assert.equal(parsed.features.length, 11);
    assert.equal(parsed.skipped, 0);
    assert.equal(parsed.ringCount, 102);
    assert.equal(parsed.ringPoints, 15852);
    assert.equal(parsed.generatedAt, snapshotDoc.generatedAt);
    assert.match(parsed.generatedAt, /^\d{4}-\d{2}-\d{2}T/);
  });

  test('all eight window states are in the snapshot, plus three extra admin-1 areas', () => {
    const parsed = parseStateBordersSnapshot(snapshotDoc);
    for (const name of STATE_BORDER_NAMES) {
      const feature = stateBorderForName(parsed.features, name);
      assert.ok(feature, `${name} is in the snapshot`);
      assert.equal(feature.name, name);
    }
    // The snapshot is a faithful extract, so it also carries the
    // three admin-1 areas the window does not list as folders:
    // Jervis Bay Territory, Lord Howe Island, Macquarie Island.
    // They are inert — no folder, no border — until a folder
    // names them.
    assert.ok(stateBorderForName(parsed.features, 'Jervis Bay Territory'));
    assert.ok(stateBorderForName(parsed.features, 'Lord Howe Island'));
    assert.ok(stateBorderForName(parsed.features, 'Macquarie Island'));
    assert.equal(stateBorderForName(parsed.features, 'No Such State'), null);
  });

  test('Queensland has 28 rings and Tasmania 12 — islands included, not just the mainland', () => {
    const parsed = parseStateBordersSnapshot(snapshotDoc);
    const qld = stateBorderForName(parsed.features, 'Queensland');
    const tas = stateBorderForName(parsed.features, 'Tasmania');
    const qldRings = qld.polygons.reduce((sum, polygon) => sum + polygon.length, 0);
    const tasRings = tas.polygons.reduce((sum, polygon) => sum + polygon.length, 0);
    assert.equal(qldRings, 28);
    assert.equal(tasRings, 12);
    assert.equal(qld.iso, 'AU-QLD');
    assert.equal(tas.iso, 'AU-TAS');
  });

  test('one outline-only shape item per ring: no fill, white outline, clamped, not pickable by contract', () => {
    const parsed = parseStateBordersSnapshot(snapshotDoc);
    const qld = stateBorderForName(parsed.features, 'Queensland');
    const items = stateBorderToShapeItems(qld, parsed.features.indexOf(qld));
    assert.equal(items.length, 28);
    for (const item of items) {
      assert.equal(item.geometry.kind, 'polygon');
      assert.equal(item.geometry.rings.length, 1);
      assert.equal(item.fill, null);
      assert.equal(item.outline, 'rgba(255, 255, 255, 1)');
      assert.equal(item.outlineWidth, STATE_BORDER_OUTLINE_WIDTH);
      assert.equal(item.outlineOnly, true);
      assert.equal(item.height, 'clampGround');
      assert.equal(item.clampTo, 'overlay');
      assert.equal(item.meta.name, 'Queensland');
      // Rings are [lon, lat] pairs carried verbatim from the
      // snapshot — no point is dropped or reordered.
      assert.ok(item.geometry.rings[0].length >= 3);
      for (const point of item.geometry.rings[0]) {
        assert.ok(Number.isFinite(point.lon) && Number.isFinite(point.lat));
      }
    }
    // Item ids are unique across the state.
    assert.equal(new Set(items.map((item) => item.id)).size, items.length);
  });

  test('borders for several open states combine, in window order, skipping unknown names', () => {
    const parsed = parseStateBordersSnapshot(snapshotDoc);
    const items = stateBordersToShapeItems(parsed.features, [
      'Queensland',
      'No Such State',
      'Tasmania',
    ]);
    // Queensland 28 rings + Tasmania 12 rings; the unknown name
    // contributes nothing and never throws.
    assert.equal(items.length, 40);
    assert.equal(items[0].meta.name, 'Queensland');
    assert.equal(items[28].meta.name, 'Tasmania');
    assert.deepEqual(stateBordersToShapeItems(parsed.features, []), []);
  });

  test('the border colour and shapes-set id are pinned, so a future palette change cannot silently collide with a layer', () => {
    assert.equal(STATE_BORDER_COLOR, '#FFFFFF');
    assert.equal(STATE_BORDER_OUTLINE_WIDTH, 2);
    assert.equal(STATE_BORDERS_SHAPES_SET_ID, 'qld-state-borders');
    assert.notEqual(STATE_BORDERS_SHAPES_SET_ID, 'qld-qfao-polygons');
  });

  test('a bad feature is skipped, never drawn half-made', () => {
    assert.equal(parseStateBorderFeature(null), null);
    assert.equal(parseStateBorderFeature({ name: 'Nowhere' }), null);
    assert.equal(
      parseStateBorderFeature({ name: 'Nowhere', polygons: [] }),
      null,
    );
    assert.equal(
      parseStateBorderFeature({
        name: 'Nowhere',
        polygons: [[[[150, -27], [151, -27]]]],
      }),
      null,
    );
    assert.equal(
      parseStateBorderFeature({
        name: 'Nowhere',
        polygons: [[[[150, -27], [151, -27], [151, -28], 'x']]],
      }),
      null,
    );
    const parsed = parseStateBordersSnapshot({
      generatedAt: '2026-12-10T00:00:00.000Z',
      features: [
        { name: 'Good', polygons: [[[[150, -27], [151, -27], [151, -28], [150, -27]]]] },
        { name: 'Bad', polygons: 'nope' },
      ],
    });
    assert.equal(parsed.features.length, 1);
    assert.equal(parsed.skipped, 1);
    assert.equal(parsed.features[0].name, 'Good');
  });

  test('fetch reads the bundled snapshot and reports its error kinds', async () => {
    const ok = await fetchStateBorders({
      fetchImpl: async () => ({
        ok: true,
        json: async () => snapshotDoc,
      }),
    });
    assert.equal(ok.features.length, 11);
    assert.equal(ok.skipped, 0);
    assert.ok(ok.fetchedAt instanceof Date);

    await assert.rejects(
      fetchStateBorders({
        fetchImpl: async () => ({ ok: false, status: 404 }),
      }),
      (error) => error instanceof StateBordersError && error.kind === 'http',
    );
    await assert.rejects(
      fetchStateBorders({
        fetchImpl: async () => ({ ok: true, json: async () => ({}) }),
      }),
      (error) => error instanceof StateBordersError && error.kind === 'invalid',
    );
    await assert.rejects(
      fetchStateBorders({ fetchImpl: null }),
      (error) => error instanceof StateBordersError && error.kind === 'network',
    );
  });
});
