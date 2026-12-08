import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  QLD_DISCLAIMER_STORAGE_KEY,
  QLD_DISCLAIMER_TEXT,
  QLD_LAYERS_STORAGE_KEY,
  defaultQueenslandLayersState,
  loadDisclaimerAccepted,
  loadQueenslandLayersState,
  minRadiusValue,
  saveDisclaimerAccepted,
  saveQueenslandLayersState,
  setQueenslandLayerOn,
  setQueenslandLayerVariable,
} from './layers-state.mjs';

const memoryStorage = (initial = {}) => {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
  };
};

describe('Queensland layers state', () => {
  test('defaults: DJI on, all zone levels shown, any radius, auto-refresh on', () => {
    const state = defaultQueenslandLayersState();
    assert.deepEqual(state, {
      layers: {
        dji: {
          on: true,
          variables: {
            showWarningZones: true,
            showEnhancedWarningZones: true,
            showRestrictedZones: true,
            minRadius: 'Any',
            autoRefresh: true,
          },
        },
      },
    });
  });

  test('empty storage loads the defaults', () => {
    assert.deepEqual(
      loadQueenslandLayersState(memoryStorage()),
      defaultQueenslandLayersState(),
    );
  });

  test('corrupt stored JSON loads the defaults', () => {
    const storage = memoryStorage({
      [QLD_LAYERS_STORAGE_KEY]: '{not json',
    });
    assert.deepEqual(
      loadQueenslandLayersState(storage),
      defaultQueenslandLayersState(),
    );
  });

  test('a saved state round-trips, and an unknown variable is dropped', () => {
    const storage = memoryStorage();
    const state = setQueenslandLayerVariable(
      setQueenslandLayerOn(defaultQueenslandLayersState(), 'dji', false),
      'dji',
      'minRadius',
      '5 km+',
    );
    state.layers.dji.variables.bogus = 'yes';
    saveQueenslandLayersState(state, storage);
    const loaded = loadQueenslandLayersState(storage);
    assert.equal(loaded.layers.dji.on, false);
    assert.equal(loaded.layers.dji.variables.minRadius, '5 km+');
    assert.equal(loaded.layers.dji.variables.bogus, undefined);
    assert.equal(loaded.layers.dji.variables.showWarningZones, true);
  });

  test('a stored state from the old two-layer pack loads DJI and ignores the removed layer', () => {
    const storage = memoryStorage({
      [QLD_LAYERS_STORAGE_KEY]: JSON.stringify({
        layers: {
          energex: { on: true, variables: { minCustomers: '100+' } },
          dji: { on: false, variables: { minRadius: '1 km+' } },
        },
      }),
    });
    const loaded = loadQueenslandLayersState(storage);
    assert.equal(loaded.layers.dji.on, false);
    assert.equal(loaded.layers.dji.variables.minRadius, '1 km+');
    assert.equal(loaded.layers.energex, undefined);
  });

  test('an out-of-range select value falls back to the default', () => {
    const storage = memoryStorage({
      [QLD_LAYERS_STORAGE_KEY]: JSON.stringify({
        layers: { dji: { on: true, variables: { minRadius: '999 km+' } } },
      }),
    });
    const loaded = loadQueenslandLayersState(storage);
    assert.equal(loaded.layers.dji.variables.minRadius, 'Any');
  });

  test('state helpers return new objects and leave the input alone', () => {
    const state = defaultQueenslandLayersState();
    const next = setQueenslandLayerVariable(
      state,
      'dji',
      'showWarningZones',
      false,
    );
    assert.equal(next.layers.dji.variables.showWarningZones, false);
    assert.equal(state.layers.dji.variables.showWarningZones, true);
  });

  test('minRadiusValue turns the select into metres', () => {
    assert.equal(minRadiusValue('Any'), 0);
    assert.equal(minRadiusValue('1 km+'), 1000);
    assert.equal(minRadiusValue('5 km+'), 5000);
    assert.equal(minRadiusValue('garbage'), 0);
    assert.equal(minRadiusValue('10+'), 0);
  });

  test('the disclaimer is not accepted until it is accepted', () => {
    const storage = memoryStorage();
    assert.equal(loadDisclaimerAccepted(storage), false);
    saveDisclaimerAccepted(true, storage);
    assert.equal(
      storage.getItem(QLD_DISCLAIMER_STORAGE_KEY),
      'accepted',
    );
    assert.equal(loadDisclaimerAccepted(storage), true);
    saveDisclaimerAccepted(false, storage);
    assert.equal(loadDisclaimerAccepted(storage), false);
  });

  test('garbage in the disclaimer key does not count as accepted', () => {
    const storage = memoryStorage({
      [QLD_DISCLAIMER_STORAGE_KEY]: 'yes',
    });
    assert.equal(loadDisclaimerAccepted(storage), false);
  });

  test('the disclaimer text covers the points it must cover', () => {
    assert.match(QLD_DISCLAIMER_TEXT, /as-is/);
    assert.match(QLD_DISCLAIMER_TEXT, /not official advice/);
    assert.match(QLD_DISCLAIMER_TEXT, /out of date/);
    assert.match(QLD_DISCLAIMER_TEXT, /check the official source/);
    assert.match(QLD_DISCLAIMER_TEXT, /before flying a drone/);
    assert.match(QLD_DISCLAIMER_TEXT, /no liability/);
    assert.match(QLD_DISCLAIMER_TEXT, /CASA/);
  });
});
