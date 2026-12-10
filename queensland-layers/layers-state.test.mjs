import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  OPENAIP_DISCLOSURE_STORAGE_KEY,
  OPENAIP_DISCLOSURE_TEXT,
  QFAO_FLOOD_WARNING_TEXT,
  QLD_DISCLAIMER_TEXT,
  QLD_LAYERS_STORAGE_KEY,
  QLD_LAYER_VARIABLES,
  applySingleOverlayOn,
  defaultQueenslandLayersState,
  loadOpenaipDisclosureAgreed,
  loadQueenslandLayersState,
  minRadiusValue,
  saveOpenaipDisclosureAgreed,
  saveQueenslandLayersState,
  setQueenslandLayerOn,
  setQueenslandLayerSectionOpen,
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
  test('defaults: everything off (nothing auto-loads at startup), one layer at a time always, sections collapsed', () => {
    const state = defaultQueenslandLayersState();
    assert.deepEqual(state, {
      sections: { dji: false, openaip: false, qfao: false },
      layers: {
        dji: {
          on: false,
          variables: {
            showWarningZones: true,
            showEnhancedWarningZones: true,
            showRestrictedZones: true,
            minRadius: 'Any',
            autoRefresh: true,
          },
        },
        openaip: {
          on: false,
          variables: {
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
            showAirfields: true,
            showHeliports: true,
            majorAirfieldsOnly: true,
            autoRefresh: true,
          },
        },
        qfao: {
          on: false,
          variables: {
            autoRefresh: true,
          },
        },
      },
    });
  });

  test('there is no compare state left: a stored compare value is ignored, never loaded back', () => {
    // Jace, 9 Dec 2026: the "Compare two layers" switch is gone,
    // checkbox and behaviour both. Stored state from before may
    // still carry `compare: true` (his own machine did) — loading
    // it must not bring the flag back in any form.
    const storage = memoryStorage({
      [QLD_LAYERS_STORAGE_KEY]: JSON.stringify({
        layers: {},
        compare: true,
      }),
    });
    const loaded = loadQueenslandLayersState(storage);
    assert.equal('compare' in loaded, false);
    // Stored on is ignored, 10 Dec 2026 (Jace): everything loads
    // off, whatever storage held.
    assert.equal(loaded.layers.dji.on, false);
    assert.equal(loaded.layers.openaip.on, false);
    // And saving the loaded state purges the stale flag for good.
    saveQueenslandLayersState(loaded, storage);
    assert.equal(
      JSON.parse(storage.getItem(QLD_LAYERS_STORAGE_KEY)).compare,
      undefined,
    );
  });

  test('sections default collapsed and one opens without touching the other', () => {
    const state = setQueenslandLayerSectionOpen(
      defaultQueenslandLayersState(),
      'openaip',
      true,
    );
    assert.deepEqual(state.sections, { dji: false, openaip: true, qfao: false });
    assert.deepEqual(defaultQueenslandLayersState().sections, {
      dji: false,
      openaip: false,
      qfao: false,
    });
    const closed = setQueenslandLayerSectionOpen(state, 'openaip', false);
    assert.deepEqual(closed.sections, { dji: false, openaip: false, qfao: false });
  });

  test('section state round-trips through storage', () => {
    const storage = memoryStorage();
    const state = setQueenslandLayerSectionOpen(
      defaultQueenslandLayersState(),
      'dji',
      true,
    );
    saveQueenslandLayersState(state, storage);
    assert.deepEqual(loadQueenslandLayersState(storage).sections, {
      dji: true,
      openaip: false,
      qfao: false,
    });
  });

  test('stored sections load only for known layers, and anything not a stored true loads collapsed', () => {
    const storage = memoryStorage({
      [QLD_LAYERS_STORAGE_KEY]: JSON.stringify({
        layers: {},
        sections: { dji: true, openaip: 'yes', flood: true },
      }),
    });
    assert.deepEqual(loadQueenslandLayersState(storage).sections, {
      dji: true,
      openaip: false,
      qfao: false,
    });
  });

  test('stored state from before sections existed loads both collapsed', () => {
    const storage = memoryStorage({
      [QLD_LAYERS_STORAGE_KEY]: JSON.stringify({
        layers: {},
        compare: true,
      }),
    });
    const loaded = loadQueenslandLayersState(storage);
    assert.deepEqual(loaded.sections, {
      dji: false,
      openaip: false,
      qfao: false,
    });
    assert.equal('compare' in loaded, false);
  });

  test('single-overlay: switching flood on switches DJI and OpenAIP off, and switching DJI on switches flood off', () => {
    // 9 Dec 2026 (Jace): one layer at a time, always. The rule
    // lives in applySingleOverlayOn so the window and the install
    // cleanup share it — and so it is testable for all three
    // layers, flood included.
    const floodOn = applySingleOverlayOn(defaultQueenslandLayersState(), 'qfao');
    assert.equal(floodOn.layers.qfao.on, true);
    assert.equal(floodOn.layers.dji.on, false);
    assert.equal(floodOn.layers.openaip.on, false);
    const djiOn = applySingleOverlayOn(floodOn, 'dji');
    assert.equal(djiOn.layers.dji.on, true);
    assert.equal(djiOn.layers.qfao.on, false);
    assert.equal(djiOn.layers.openaip.on, false);
    const openaipOn = applySingleOverlayOn(djiOn, 'openaip');
    assert.equal(openaipOn.layers.openaip.on, true);
    assert.equal(openaipOn.layers.dji.on, false);
    assert.equal(openaipOn.layers.qfao.on, false);
    // Switching a layer off leaves the others exactly as they were.
    const floodOff = setQueenslandLayerOn(floodOn, 'qfao', false);
    assert.equal(floodOff.layers.qfao.on, false);
    assert.equal(floodOff.layers.dji.on, false);
    assert.equal(floodOff.layers.openaip.on, false);
    // The input is left alone (defaults are all off now, 10 Dec 2026).
    assert.equal(defaultQueenslandLayersState().layers.dji.on, false);
  });

  test('stored state from before flood existed loads flood off with its section collapsed', () => {
    // A machine that saved state under the two-layer pack has no
    // qfao row at all: flood must load off, never on by accident,
    // and its section collapsed.
    const storage = memoryStorage({
      [QLD_LAYERS_STORAGE_KEY]: JSON.stringify({
        layers: {
          dji: { on: true, variables: {} },
          openaip: { on: false, variables: {} },
        },
        sections: { dji: true, openaip: false },
      }),
    });
    const loaded = loadQueenslandLayersState(storage);
    assert.equal(loaded.layers.qfao.on, false);
    assert.equal(loaded.layers.qfao.variables.autoRefresh, true);
    assert.equal(loaded.sections.qfao, false);
    assert.equal(loaded.sections.dji, true);
    // And a stored DJI switch does not come back on either:
    // stored on is ignored, 10 Dec 2026 (Jace) — everything
    // loads off, whatever storage held.
    assert.equal(loaded.layers.dji.on, false);
    // A stored flood switch does NOT round-trip anymore: saving
    // qfao on and loading it back still loads off.
    const storage2 = memoryStorage();
    saveQueenslandLayersState(
      setQueenslandLayerOn(defaultQueenslandLayersState(), 'qfao', true),
      storage2,
    );
    assert.equal(
      loadQueenslandLayersState(storage2).layers.qfao.on,
      false,
    );
  });

  test('the flood warning text covers the points it must cover', () => {
    assert.match(QFAO_FLOOD_WARNING_TEXT, /Do not decide whether a property floods/);
    assert.match(QFAO_FLOOD_WARNING_TEXT, /broad estimate/);
    assert.match(QFAO_FLOOD_WARNING_TEXT, /does not show flood depth/);
    assert.match(QFAO_FLOOD_WARNING_TEXT, /how often flooding happens/);
    assert.match(QFAO_FLOOD_WARNING_TEXT, /how likely it is/);
    assert.match(QFAO_FLOOD_WARNING_TEXT, /council's flood map and planning scheme/);
    assert.match(QFAO_FLOOD_WARNING_TEXT, /get professional advice/);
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

  test('the disclaimer text covers the points it must cover', () => {
    // Legal paragraphs unchanged, 10 Dec 2026 — only the scope
    // line and the plain-language note are new.
    assert.match(QLD_DISCLAIMER_TEXT, /as-is/);
    assert.match(QLD_DISCLAIMER_TEXT, /not official advice/);
    assert.match(QLD_DISCLAIMER_TEXT, /out of date/);
    assert.match(QLD_DISCLAIMER_TEXT, /check the official source/);
    assert.match(QLD_DISCLAIMER_TEXT, /before flying a drone/);
    assert.match(QLD_DISCLAIMER_TEXT, /no liability/);
    assert.match(QLD_DISCLAIMER_TEXT, /CASA/);
    // Scope is Australia-wide AND Queensland-specific, 10 Dec
    // 2026 (Jace) — not Queensland-only as it read before.
    assert.match(QLD_DISCLAIMER_TEXT, /Australia and Queensland layers/);
    assert.match(QLD_DISCLAIMER_TEXT, /Australia-wide layers/);
    assert.match(QLD_DISCLAIMER_TEXT, /Queensland-specific layers/);
    // Plain-language note: free public data only — no API keys,
    // no accounts, no locked or paywalled feeds.
    assert.match(QLD_DISCLAIMER_TEXT, /In plain language/);
    assert.match(QLD_DISCLAIMER_TEXT, /free public data only/);
    assert.match(QLD_DISCLAIMER_TEXT, /no API keys/);
    assert.match(QLD_DISCLAIMER_TEXT, /no accounts/);
    assert.match(QLD_DISCLAIMER_TEXT, /no locked or paywalled feeds/);
    assert.match(QLD_DISCLAIMER_TEXT, /nothing here asks you to sign in/);
  });

  test('the OpenAIP disclosure is not agreed to until it is agreed to', () => {
    const storage = memoryStorage();
    assert.equal(loadOpenaipDisclosureAgreed(storage), false);
    saveOpenaipDisclosureAgreed(true, storage);
    assert.equal(
      storage.getItem(OPENAIP_DISCLOSURE_STORAGE_KEY),
      'agreed',
    );
    assert.equal(loadOpenaipDisclosureAgreed(storage), true);
    saveOpenaipDisclosureAgreed(false, storage);
    assert.equal(loadOpenaipDisclosureAgreed(storage), false);
  });

  test('garbage in the OpenAIP disclosure key does not count as agreed', () => {
    const storage = memoryStorage({
      [OPENAIP_DISCLOSURE_STORAGE_KEY]: 'yes',
    });
    assert.equal(loadOpenaipDisclosureAgreed(storage), false);
  });

  test('the OpenAIP disclosure text covers the points it must cover', () => {
    assert.match(OPENAIP_DISCLOSURE_TEXT, /community/);
    assert.match(OPENAIP_DISCLOSURE_TEXT, /not authoritative/);
    assert.match(OPENAIP_DISCLOSURE_TEXT, /CASA/);
    assert.match(OPENAIP_DISCLOSURE_TEXT, /Airservices Australia/);
    assert.match(OPENAIP_DISCLOSURE_TEXT, /not certified/);
    assert.match(OPENAIP_DISCLOSURE_TEXT, /check the official source/);
    assert.match(OPENAIP_DISCLOSURE_TEXT, /AIP/);
    assert.match(OPENAIP_DISCLOSURE_TEXT, /ERSA/);
    assert.match(OPENAIP_DISCLOSURE_TEXT, /NOTAMs/);
    assert.match(OPENAIP_DISCLOSURE_TEXT, /dated snapshot/);
    assert.match(OPENAIP_DISCLOSURE_TEXT, /8 December 2026/);
    assert.match(OPENAIP_DISCLOSURE_TEXT, /not a live feed/);
    assert.match(OPENAIP_DISCLOSURE_TEXT, /no liability/);
  });

  test('an OpenAIP state round-trips, and a stored on value without the layer falls back to off', () => {
    const storage = memoryStorage();
    const state = setQueenslandLayerVariable(
      defaultQueenslandLayersState(),
      'openaip',
      'showBand1',
      false,
    );
    saveQueenslandLayersState(state, storage);
    const loaded = loadQueenslandLayersState(storage);
    assert.equal(loaded.layers.openaip.on, false);
    assert.equal(loaded.layers.openaip.variables.showBand1, false);
    assert.equal(loaded.layers.openaip.variables.showBand0, true);
    // A stored OpenAIP row with no on value defaults to off, not on.
    const storage2 = memoryStorage({
      [QLD_LAYERS_STORAGE_KEY]: JSON.stringify({
        layers: { openaip: { variables: {} } },
      }),
    });
    assert.equal(
      loadQueenslandLayersState(storage2).layers.openaip.on,
      false,
    );
  });

  test('stored garbage for the new band/type toggles falls back to on (all on)', () => {
    const storage = memoryStorage({
      [QLD_LAYERS_STORAGE_KEY]: JSON.stringify({
        layers: {
          openaip: {
            on: true,
            variables: {
              showBand1: 'yes',
              showBand6: 0,
              showDanger: null,
              showHeliports: 'off',
            },
          },
        },
      }),
    });
    const loaded = loadQueenslandLayersState(storage);
    assert.equal(loaded.layers.openaip.variables.showBand1, true);
    assert.equal(loaded.layers.openaip.variables.showBand6, true);
    assert.equal(loaded.layers.openaip.variables.showDanger, true);
    assert.equal(loaded.layers.openaip.variables.showHeliports, true);
  });

  test('the superseded coarse group keys are ignored on load, never applied', () => {
    // Stored state from before the per-band toggles (8 Dec 2026)
    // may still carry showControlled / showSpecialUse / showClassG.
    // They are dropped — the new band/type toggles default to on —
    // so an old stored "off" can never silently hide a band.
    const storage = memoryStorage({
      [QLD_LAYERS_STORAGE_KEY]: JSON.stringify({
        layers: {
          openaip: {
            on: true,
            variables: {
              showControlled: false,
              showSpecialUse: false,
              showClassG: false,
            },
          },
        },
      }),
    });
    const loaded = loadQueenslandLayersState(storage);
    assert.equal(loaded.layers.openaip.variables.showControlled, undefined);
    assert.equal(loaded.layers.openaip.variables.showSpecialUse, undefined);
    assert.equal(loaded.layers.openaip.variables.showClassG, undefined);
    assert.equal(loaded.layers.openaip.variables.showBand1, true);
    assert.equal(loaded.layers.openaip.variables.showDanger, true);
  });

  test('every new toggle has a label carrying its colour range and a swatch', () => {
    const openaip = QLD_LAYER_VARIABLES.openaip;
    const byKey = Object.fromEntries(openaip.map((v) => [v.key, v]));
    // Seven band toggles, one per altitude band, each visible with
    // the band colour as its swatch.
    const bands = [
      ['showBand0', 'GND – 1,000 FT', '#00ACC1'],
      ['showBand1', '1,000 – 2,500 FT', '#1E88E5'],
      ['showBand2', '2,500 – 4,500 FT', '#43A047'],
      ['showBand3', '4,500 – 6,500 FT', '#7CB342'],
      ['showBand4', '6,500 – 8,500 FT', '#5E35B1'],
      ['showBand5', '8,500 FT – FL125', '#8E24AA'],
      ['showBand6', 'FL125 and above', '#D81B60'],
    ];
    for (const [key, label, swatch] of bands) {
      assert.equal(byKey[key].label, label);
      assert.equal(byKey[key].swatch, swatch);
      assert.equal(byKey[key].visible, true);
      assert.equal(byKey[key].default, true);
    }
    // Three special-use toggles, all red, all visible.
    for (const key of ['showRestricted', 'showDanger', 'showProhibited']) {
      assert.equal(byKey[key].swatch, '#E53935');
      assert.equal(byKey[key].visible, true);
      assert.equal(byKey[key].default, true);
    }
    // Airfields blue, heliports teal, both visible.
    assert.equal(byKey.showAirfields.swatch, '#0288D1');
    assert.equal(byKey.showHeliports.swatch, '#00897B');
    assert.equal(byKey.showAirfields.visible, true);
    assert.equal(byKey.showHeliports.visible, true);
    // DJI's three toggles are visible too, in DJI's own colours.
    const dji = Object.fromEntries(
      QLD_LAYER_VARIABLES.dji.map((v) => [v.key, v]),
    );
    assert.equal(dji.showWarningZones.swatch, '#FFCC00');
    assert.equal(dji.showEnhancedWarningZones.swatch, '#EE8815');
    assert.equal(dji.showRestrictedZones.swatch, '#FC3424');
    assert.equal(dji.showWarningZones.visible, true);
    assert.equal(dji.showEnhancedWarningZones.visible, true);
    assert.equal(dji.showRestrictedZones.visible, true);
    // The Options-only variables stay out of the visible row.
    assert.equal(byKey.majorAirfieldsOnly.visible, undefined);
    assert.equal(byKey.autoRefresh.visible, undefined);
    assert.equal(dji.minRadius.visible, undefined);
  });
});
