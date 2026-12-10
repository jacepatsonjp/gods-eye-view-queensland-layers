import test from 'node:test';
import assert from 'node:assert/strict';
import { AUSTRALIAN_STATES } from './layers-window.mjs';

// The state folders under Australia (Jace, 8 Dec 2026): the normal
// list order is alphabetical, and Queensland is the only state being
// worked on — the rest are empty placeholders. These tests lock that
// order in so a later edit cannot silently reorder or refill them.
test('state folders are the eight states and territories, alphabetical', () => {
  const names = AUSTRALIAN_STATES.map((state) => state.name);
  assert.deepEqual(names, [
    'Australian Capital Territory',
    'New South Wales',
    'Northern Territory',
    'Queensland',
    'South Australia',
    'Tasmania',
    'Victoria',
    'Western Australia',
  ]);
  assert.deepEqual(names, [...names].sort());
});

test('Queensland is the only active state', () => {
  const active = AUSTRALIAN_STATES.filter((state) => state.active);
  assert.equal(active.length, 1);
  assert.equal(active[0].name, 'Queensland');
});
